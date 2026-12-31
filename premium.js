// Applique le décor du jeu choisi à l'écran de décollage.
if (typeof intro === 'function') {
  const base = intro;
  intro = id => { document.body.dataset.skin = id; base(id); };
}
