const GaribaldkaProgress = (() => {
  const copy = {
    pl: ['Ukończone','Wygrane','Przegrane','Skuteczność','Najlepsza seria wygranych','Porzucone','Ostatnie wyniki','Brak zapisanych wyników','Wygrana','Przegrana','Remis','Porzucenie'],
    en: ['Completed','Wins','Losses','Win rate','Best winning streak','Abandoned','Recent results','No recorded results','Win','Loss','Draw','Abandoned'],
    es: ['Completadas','Victorias','Derrotas','Tasa de victorias','Mejor racha de victorias','Abandonadas','Resultados recientes','Sin resultados registrados','Victoria','Derrota','Empate','Abandono'],
    de: ['Abgeschlossen','Siege','Niederlagen','Siegquote','Beste Siegesserie','Aufgegeben','Letzte Ergebnisse','Keine gespeicherten Ergebnisse','Sieg','Niederlage','Unentschieden','Aufgabe'],
    'zh-Hans': ['已完成','胜场','负场','胜率','最长连胜','已放弃','近期结果','暂无记录','胜利','失败','平局','放弃'],
    hi: ['पूरे खेल','जीत','हार','जीत की दर','सबसे लंबी जीत की लड़ी','छोड़े गए','हाल के नतीजे','कोई नतीजा दर्ज नहीं है','जीत','हार','बराबरी','छोड़ा गया'],
    fr: ['Terminées','Victoires','Défaites','Taux de victoire','Meilleure série de victoires','Abandonnées','Derniers résultats','Aucun résultat enregistré','Victoire','Défaite','Égalité','Abandon'],
    ar: ['المكتملة','الفوز','الخسارة','نسبة الفوز','أطول سلسلة انتصارات','المتروكة','آخر النتائج','لا توجد نتائج مسجلة','فوز','خسارة','تعادل','ترك المباراة'],
    it: ['Completate','Vittorie','Sconfitte','Percentuale di vittorie','Miglior serie di vittorie','Abbandonate','Ultimi risultati','Nessun risultato registrato','Vittoria','Sconfitta','Pareggio','Abbandono'],
    uk: ['Завершені','Перемоги','Поразки','Частка перемог','Найдовша серія перемог','Покинуті','Останні результати','Немає збережених результатів','Перемога','Поразка','Нічия','Покинута гра']
  };
  const outcomeLabels = { win: 8, loss: 9, draw: 10, abandoned: 11 };
  const get = id => document.getElementById(id);

  function paintStats(language, results) {
    const labels = copy[language] ?? copy.en;
    const counts = { win: 0, loss: 0, draw: 0, abandoned: 0 };
    let streak = 0;
    let best = 0;
    for (const { outcome } of results) {
      counts[outcome]++;
      streak = outcome === 'win' ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    const decided = counts.win + counts.loss;
    const number = new Intl.NumberFormat(language);
    const rate = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
    const values = [decided + counts.draw, counts.win, counts.loss,
      decided ? rate.format(counts.win / decided) : '—', best, counts.abandoned];
    const metrics = get('statistics-metrics');
    metrics.replaceChildren(...values.map((value, index) => {
      const pair = document.createElement('div');
      pair.className = 'progress-stat';
      const term = document.createElement('dt');
      term.textContent = labels[index];
      const detail = document.createElement('dd');
      detail.textContent = typeof value === 'number' ? number.format(value) : value;
      pair.append(term, detail);
      return pair;
    }));
    get('statistics-recent-title').textContent = labels[6];
    const empty = get('statistics-empty');
    empty.hidden = results.length > 0;
    empty.textContent = labels[7];
    const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
    get('statistics-recent').replaceChildren(...results.slice(-8).reverse().map(({ outcome, endedAt }) => {
      const item = document.createElement('li');
      const result = document.createElement('strong');
      result.textContent = labels[outcomeLabels[outcome]];
      const time = document.createElement('time');
      time.dateTime = new Date(endedAt).toISOString();
      time.textContent = date.format(endedAt);
      item.append(result, time);
      return item;
    }));
  }

  return { paintStats };
})();
