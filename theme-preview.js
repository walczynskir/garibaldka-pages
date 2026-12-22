(() => {
  const view = GamesChestSolitaireBoard;
  view.previewTheme();
  document.querySelector('.gc-theme-preview-scene').dataset.gcPalette = document.documentElement.dataset.gcPalette;
  const draw = value => {
    const button = document.createElement('button');
    button.type = 'button';
    return view.card(value, button);
  };
  const rows = [[29], [18, 30], [37], [38, 63], [58, 83], [94], [53], [75]];
  view.tableau(document.getElementById('tableau'), { rows, goals: [[13], [], [], [], [], [], [26], []] }, draw);
  const seats = [
    { id: 'opponent', name: 'Computer', reserve: 72, waste: 81, secondary: true },
    { id: 'supply', name: 'You', reserve: 15, waste: 47, secondary: false }
  ];
  for (const seat of seats) {
    const stock = view.stockFace(draw(), { available: true, secondary: seat.secondary });
    view.playerPiles(document.getElementById(seat.id), seat.name, [
      { caption: 'Reserve', element: draw(seat.reserve) },
      { caption: 'Stock', element: stock, size: 24 },
      { caption: 'Waste', element: draw(seat.waste) }
    ]);
  }
})();
