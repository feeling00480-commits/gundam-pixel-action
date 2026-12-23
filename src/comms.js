// Mega-Boss in-battle CRT comms controller

export function createMegaBossComms({
  el,
  pilotEl,
  textEl,
  imgEl,
  sigEl,
  pilotUrls,
  t,
  sfx,
  isTouchUiEnabled,
}) {
  const commsState = {
    active: false,
    fullText: '',
    shownChars: 0,
    charAccum: 0,
    holdTimer: 0,
  };

  function hide() {
    commsState.active = false;
    commsState.fullText = '';
    commsState.shownChars = 0;
    commsState.charAccum = 0;
    commsState.holdTimer = 0;
    if (el) {
      el.classList.remove('open', 'phase-intro', 'phase-damaged', 'phase-retreat', 'faction-zeon', 'faction-efsf');
    }
  }

  function trigger(bossOrPilot, phase = 'intro', overrideTier = null) {
    if (!el) return;
    let pilotKey = 'char';
    let tier = 1;
    if (typeof bossOrPilot === 'string') {
      pilotKey = bossOrPilot === 'amuro' ? 'amuro' : 'char';
      tier = (overrideTier && overrideTier >= 2) ? 2 : 1;
    } else if (bossOrPilot) {
      if (!bossOrPilot.isMegaBoss) return;
      pilotKey = bossOrPilot.type === 'boss_char' ? 'char' : 'amuro';
      tier = (bossOrPilot.encounterNum || 1) >= 2 ? 2 : 1;
    }

    const line = t(`comms.${pilotKey}.${tier}.${phase}`);
    const imgUrl = pilotUrls[`${pilotKey}_${phase}`] || pilotUrls[`${pilotKey}_intro`];

    el.classList.toggle('touch-mode', isTouchUiEnabled());
    el.classList.toggle('faction-zeon', pilotKey === 'char');
    el.classList.toggle('faction-efsf', pilotKey === 'amuro');
    el.classList.remove('phase-intro', 'phase-damaged', 'phase-retreat');
    el.classList.add(`phase-${phase}`);
    if (pilotEl) pilotEl.textContent = t(`comms.pilot.${pilotKey}`);
    if (sigEl) sigEl.textContent = phase === 'retreat' ? 'SIGNAL ERR' : (phase === 'damaged' ? 'WARN ●' : 'REC ●');
    if (imgEl) imgEl.src = imgUrl;
    if (textEl) textEl.textContent = '';

    commsState.active = true;
    commsState.fullText = line;
    commsState.shownChars = 0;
    commsState.charAccum = 0;
    commsState.holdTimer = 3.8;

    el.classList.add('open');
    sfx.playCommsBeep(phase !== 'intro');
  }

  function tick(dt, { isPlaying, gameOver, pauseMenuOpen }) {
    if (!commsState.active) return;
    if (!isPlaying || gameOver) {
      hide();
      return;
    }
    if (pauseMenuOpen) return; // Hold current line while ESC pause menu is open

    const full = commsState.fullText;
    if (commsState.shownChars < full.length) {
      commsState.charAccum += dt * 38;
      const next = Math.min(full.length, Math.floor(commsState.charAccum));
      if (next !== commsState.shownChars) {
        commsState.shownChars = next;
        if (textEl) textEl.textContent = full.slice(0, next);
      }
    } else {
      commsState.holdTimer -= dt;
      if (commsState.holdTimer <= 0) {
        hide();
      }
    }
  }

  return { hide, trigger, tick };
}
