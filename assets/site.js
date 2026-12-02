(() => {
  "use strict";

  const words = window.KOTOBA_WORDS ?? [];
  const wordsById = new Map(words.map(word => [word.i, word]));
  const volumeNames = { 1: "第一册", 2: "第二册" };
  const lessonKey = word => word.v + "-" + word.l;
  const lessons = new Map();
  for (const word of words) {
    const key = lessonKey(word);
    if (!lessons.has(key)) lessons.set(key, word);
  }

  const normalize = text => text.normalize("NFKC").toLowerCase().trim()
    .replace(/[ァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) - 0x60));
  const searchableWords = words.map(word => ({
    word,
    searchText: [word.w, word.k, word.m].map(normalize)
  }));
  const escapeHtml = text => String(text).replace(/[&<>"']/g, char =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const byId = id => document.getElementById(id);

  const filters = byId("filters");
  const query = byId("query");
  const volume = byId("volume");
  const lesson = byId("lesson");
  const list = byId("word-list");
  const detail = byId("detail");
  const previous = byId("previous");
  const next = byId("next");
  const narrow = window.matchMedia("(max-width: 760px)");
  const pageSize = 10;
  let matching = words;
  let page = 1;
  let selectedId = "";

  function updateLessons() {
    const current = lesson.value;
    lesson.replaceChildren(new Option("全部课次", ""));
    for (const [key, word] of lessons) {
      if (volume.value && String(word.v) !== volume.value) continue;
      const prefix = volume.value ? "" : volumeNames[word.v] + " · ";
      lesson.add(new Option(prefix + "第 " + word.l + " 课 · " + word.lt, key));
    }
    lesson.value = [...lesson.options].some(option => option.value === current) ? current : "";
  }

  function applyFilters() {
    const tokens = normalize(query.value).split(/\s+/).filter(Boolean);
    matching = searchableWords.filter(({ word, searchText }) =>
      (!volume.value || String(word.v) === volume.value) &&
      (!lesson.value || lessonKey(word) === lesson.value) &&
      tokens.every(token => searchText.some(field => field.includes(token)))
    ).map(({ word }) => word);
    page = 1;
    render();
  }

  function wordDetails(word) {
    return `
      <p class="word-head" lang="ja">${escapeHtml(word.w)}</p>
      <p class="reading" lang="ja">${escapeHtml(word.k)} ${escapeHtml(word.a || "")}</p>
      <dl>
        <div><dt>中文释义</dt><dd>${escapeHtml(word.m || "发音练习词例")}</dd></div>
        <div><dt>词性</dt><dd lang="ja">${escapeHtml(word.p || "未标注")}</dd></div>
        <div><dt>课次</dt><dd>${volumeNames[word.v]} · 第 ${word.l} 课 <span lang="ja">${escapeHtml(word.lt)}</span></dd></div>
      </dl>
      <button type="button" class="audio" data-speak="${escapeHtml(word.i)}">播放日语发音</button>
      <p class="audio-status" role="status"></p>`;
  }

  function render() {
    const start = (page - 1) * pageSize;
    const visible = matching.slice(start, start + pageSize);
    if (!visible.some(word => word.i === selectedId)) selectedId = visible[0]?.i ?? "";
    const selected = wordsById.get(selectedId);
    list.innerHTML = visible.map(word => {
      const active = word.i === selectedId;
      return `<li>
        <button type="button" class="word-row" data-word="${escapeHtml(word.i)}" aria-expanded="${active}"
          aria-controls="${narrow.matches ? "inline-detail" : "detail"}">
          <span lang="ja"><strong>${escapeHtml(word.w)}</strong><small>${escapeHtml(word.k)}</small></span>
          <span>${escapeHtml(word.m || "发音练习词例")}</span><span class="arrow" aria-hidden="true">›</span>
        </button>
        ${active && narrow.matches ? '<div id="inline-detail" class="detail inline-detail">' + wordDetails(word) + '</div>' : ""}
      </li>`;
    }).join("");
    const pageCount = Math.ceil(matching.length / pageSize);
    byId("result-count").textContent = "共 " + matching.length.toLocaleString("zh-CN") + " 词";
    byId("empty").hidden = visible.length > 0;
    byId("pagination").hidden = pageCount < 2;
    byId("page-label").textContent = "第 " + page + " / " + pageCount + " 页";
    previous.disabled = page === 1;
    next.disabled = page >= pageCount;
    detail.innerHTML = "<h2>词条详情</h2>" + (selected && !narrow.matches
      ? wordDetails(selected)
      : '<p class="detail-note">搜索单词或切换课次后，可在这里查看详情。</p>');
  }

  let currentAudio;

  function speak(button) {
    const word = wordsById.get(button.dataset.speak);
    if (!word) return;
    const status = button.nextElementSibling;
    currentAudio?.pause();
    window.speechSynthesis?.cancel();
    status.textContent = "";
    const clip = new Audio("demo/audio/nemo/words/" + encodeURIComponent(word.i) + ".wav");
    currentAudio = clip;
    clip.play().catch(() => {
      if (currentAudio !== clip) return;
      currentAudio = null;
      speakWithSystemVoice(word, status);
    });
  }

  function speakWithSystemVoice(word, status) {
    const synthesis = window.speechSynthesis;
    const voice = synthesis?.getVoices().find(item => item.lang.toLowerCase().startsWith("ja"));
    if (!voice || !window.SpeechSynthesisUtterance) {
      status.textContent = "暂无法播放。可先在系统语音设置中添加日语语音。";
      return;
    }
    status.textContent = "";
    synthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word.k);
    utterance.lang = "ja-JP";
    utterance.voice = voice;
    utterance.onerror = event => {
      if (event.error !== "canceled" && event.error !== "interrupted") {
        status.textContent = "发音播放失败，请重试。";
      }
    };
    synthesis.speak(utterance);
  }

  filters.addEventListener("submit", event => event.preventDefault());
  query.addEventListener("input", event => { if (!event.isComposing) applyFilters(); });
  query.addEventListener("compositionend", applyFilters);
  volume.addEventListener("change", () => { updateLessons(); applyFilters(); });
  lesson.addEventListener("change", applyFilters);
  byId("clear").addEventListener("click", () => {
    filters.reset();
    updateLessons();
    applyFilters();
    query.focus();
  });
  previous.addEventListener("click", () => { page--; render(); });
  next.addEventListener("click", () => { page++; render(); });
  document.querySelector(".content-grid").addEventListener("click", event => {
    const row = event.target.closest("[data-word]");
    const audio = event.target.closest("[data-speak]");
    if (row && row.dataset.word !== selectedId) {
      selectedId = row.dataset.word;
      render();
      list.querySelector('[aria-expanded="true"]')?.focus({ preventScroll: true });
    }
    if (audio) speak(audio);
  });
  narrow.addEventListener("change", render);
  window.speechSynthesis?.getVoices();
  byId("word-total").textContent = words.length.toLocaleString("zh-CN");
  byId("lesson-total").textContent = lessons.size;
  if (!words.length) {
    byId("empty-message").textContent = "词库数据加载失败，请确认网站文件完整后刷新。";
    byId("clear").hidden = true;
  }
  updateLessons();
  render();
})();
