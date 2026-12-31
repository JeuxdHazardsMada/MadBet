// Retour au menu MadBet, proposé seulement sur l’accueil des jeux et dans l’application.
(() => {
  document.querySelector('#views [data-v=lobby]').textContent = 'Accueil';
  if (parent === window) return;
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.v = 'exit'; b.textContent = 'Menu MadBet';
  b.addEventListener('click', e => { e.stopPropagation(); parent.postMessage({ type: 'crash-exit' }, '*'); });
  document.getElementById('views').append(b);
})();
