document.addEventListener('DOMContentLoaded', () => {
  const introduction = {
    pl: "Naciśnij „+”, aby zacząć. Opróżnij własną rezerwę, stos odkryty i talię. Dotknij dostępnej karty, potem miejsca docelowego. Wspólne stosy środkowe buduje się od asa do króla w jednym kolorze.",
    en: "Press “+” to start. Empty your reserve, waste and stock. Tap an available card, then its destination. Build shared foundations from ace to king in suit.",
    de: "Starte mit „+“. Leere deine Reserve, den Ablagestapel und den Vorrat. Tippe auf eine verfügbare Karte und dann auf ihr Ziel. Baue die gemeinsamen Grundstapel in derselben Farbe vom Ass bis zum König auf.",
    es: "Pulsa «+» para empezar. Vacía tu reserva, el descarte y el mazo. Toca una carta disponible y luego su destino. Completa las bases comunes del as al rey, por palo.",
    fr: "Lancez une partie avec « + ». Videz votre réserve, votre défausse et votre pioche. Touchez une carte disponible, puis sa destination. Complétez les fondations communes de l’as au roi, par couleur.",
    it: "Premi «+» per iniziare. Svuota riserva, scarti e mazzo. Tocca una carta disponibile e poi la destinazione. Completa le basi comuni dall’asso al re, per seme.",
    uk: "Натисніть «+», щоб почати. Звільніть власний резерв, стопку скидання й колоду. Торкніться доступної карти, а потім місця призначення. Спільні стопки складаються від туза до короля за мастю.",
    ar: "اضغط على «+» للبدء. أفرغ احتياطك وكومة المهملات ورزمة السحب. اضغط على بطاقة متاحة ثم مكان وضعها. رتب الأكوام المشتركة من الآس إلى الملك لكل نوع.",
    hi: "शुरू करने के लिए «+» दबाएँ। अपने रिज़र्व, खुले ढेर और बंद ढेर के पत्ते खत्म करें। खेलने योग्य पत्ता चुनें, फिर उसकी जगह चुनें। साझा ढेरों में एक ही सूट के पत्ते इक्के से बादशाह तक रखें।",
    "zh-Hans": "点击“+”开始。清空自己的储备堆、弃牌堆和牌库。先点可用的牌，再点目标位置。公共基础堆按花色从 A 到 K 叠放。",
  };

  window.GamesChestWelcome.mount({
    game: "garibaldka",
    destination: document.querySelector("dialog.shared-settings .settings-body"),
    getContent: language => introduction[language] ?? introduction.en,
  });
});
