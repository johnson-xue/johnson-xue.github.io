(() => {
  const quizzes = Array.from(document.querySelectorAll('.quiz[data-answer]'));
  const scoreEl = document.querySelector('[data-quiz-score]');
  const pageKey = `gfl:quiz:${window.location.pathname.split('/').pop() || 'lesson'}`;
  const state = new Map();

  function loadSaved() {
    try {
      const raw = window.localStorage.getItem(pageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveState(saved) {
    try {
      const answered = Object.keys(saved.answers || {}).length;
      const correct = Object.values(saved.answers || {}).filter((x) => x && x.correct).length;
      const payload = {
        total: quizzes.length,
        answered,
        correct,
        completed: quizzes.length > 0 && correct === quizzes.length,
        updatedAt: new Date().toISOString(),
        answers: saved.answers || {},
      };
      window.localStorage.setItem(pageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function updateScore() {
    if (!scoreEl || quizzes.length === 0) return;
    let answered = 0;
    let correct = 0;
    for (const val of state.values()) {
      answered += 1;
      if (val) correct += 1;
    }
    const badge = correct === quizzes.length ? ' · 已通关' : '';
    scoreEl.textContent = `自测进度：已答 ${answered} / ${quizzes.length}，答对 ${correct} 题${badge}`;
  }

  const saved = loadSaved();
  if (!saved.answers) saved.answers = {};

  function applySelection(quiz, idx, choice, persist) {
    const answer = quiz.dataset.answer;
    const explainOk = quiz.dataset.explainOk || '回答正确。';
    const explainErr = quiz.dataset.explainErr || '再核对一下核心机制与对照表。';
    const buttons = Array.from(quiz.querySelectorAll('button[data-choice]'));
    const feedback = quiz.querySelector('.feedback');
    const isCorrect = choice === answer;
    state.set(idx, isCorrect);

    buttons.forEach((b) => {
      b.classList.remove('is-correct', 'is-wrong');
      if (b.dataset.choice === answer) {
        b.classList.add('is-correct');
      } else if (b.dataset.choice === choice && !isCorrect) {
        b.classList.add('is-wrong');
      }
    });

    if (feedback) {
      feedback.className = `feedback ${isCorrect ? 'ok' : 'err'}`;
      feedback.textContent = isCorrect ? `正确：${explainOk}` : `有误：${explainErr}`;
    }

    if (persist) {
      saved.answers[String(idx)] = { choice, correct: isCorrect };
      saveState(saved);
    }
    updateScore();
  }

  quizzes.forEach((quiz, idx) => {
    const buttons = Array.from(quiz.querySelectorAll('button[data-choice]'));
    const prev = saved.answers[String(idx)];
    if (prev && prev.choice) {
      applySelection(quiz, idx, prev.choice, false);
    }
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => applySelection(quiz, idx, btn.dataset.choice, true));
    });
  });

  updateScore();
})();
