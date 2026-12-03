/* Impressum, drawn into a canvas (as on it-is-not-a-game-of-luck.com/imprint) so the contact
   details are not plain text for address harvesters. The e-mail address only exists in pieces.
   Same three text styles as the rest of the site: 16px/400 for the details, 13px/400 for labels. */
(function(){
"use strict";
const TXT = {
  de:{title:"Impressum", back:"Zurück", country:"Deutschland", register:"Registereintrag", md:"Geschäftsführer",
      vat:"Umsatzsteuer-ID gemäß § 27a UStG", contact:"Kontakt", resp:"Verantwortlich für den Inhalt",
      note:"Die Angaben werden als Bild angezeigt, um sie vor automatischem Auslesen zu schützen.",
      aria:"Kontaktangaben der Drei E Ingenieurgesellschaft UG (haftungsbeschränkt)", doc:"Impressum & Datenschutz · EL → ED Umstieg"},
  en:{title:"Imprint", back:"Back", country:"Germany", register:"Commercial register", md:"Managing director",
      vat:"VAT ID (§ 27a UStG)", contact:"Contact", resp:"Responsible for content",
      note:"This information is displayed as an image to protect it against automated data collection.",
      aria:"Contact information for Drei E Ingenieurgesellschaft UG (haftungsbeschränkt)", doc:"Imprint · EL → ED Umstieg"}
};
const lang="de";

const cv=document.getElementById("imprint"), ctx=cv.getContext("2d");
const W=360, LINE=22, LABEL=18, GAP=16;

function blocks(t){
  const mail=["muehen",".","atlanten","-8l","@","icloud",".","com"];   // never one string in the source
  return [
    [null, ["Drei E Ingenieurgesellschaft UG","(haftungsbeschränkt)","Vetschauer Weg 63","52072 Aachen",t.country]],
    [t.register, ["Amtsgericht Aachen, HRB 16750"]],
    [t.md, ["Florian Hillen"]],
    [t.vat, ["DE276412544"]],
    [t.contact, [mail.join("")]],
    [t.resp, ["Florian Hillen"]],
  ];
}
function draw(){
  const t=TXT[lang], cs=getComputedStyle(document.documentElement);
  const text=cs.getPropertyValue("--text").trim(), muted=cs.getPropertyValue("--muted").trim();
  const list=blocks(t);
  const H=list.reduce((h,[lbl,lines])=>h+(lbl?LABEL:0)+lines.length*LINE,0)+GAP*(list.length-1);
  const dpr=Math.min(window.devicePixelRatio||1,3);
  cv.width=W*dpr; cv.height=H*dpr; cv.style.width=W+"px"; cv.style.height=H+"px";
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H); ctx.textBaseline="top";
  const body='16px "Open Sans", system-ui, sans-serif', small='13px "Open Sans", system-ui, sans-serif';
  let y=0;
  for(const [lbl,lines] of list){
    if(lbl){ ctx.font=small; ctx.fillStyle=muted; ctx.fillText(lbl,0,y); y+=LABEL; }
    ctx.font=body; ctx.fillStyle=text;
    for(const s of lines){ ctx.fillText(s,0,y); y+=LINE; }
    y+=GAP;
  }
}
function apply(){
  const t=TXT[lang];
  document.documentElement.lang=lang; document.title=t.doc;
  document.getElementById("title").textContent=t.title;
  document.getElementById("back").textContent=t.back;
  document.getElementById("note").textContent=t.note;
  cv.setAttribute("aria-label",t.aria);
  draw();
}
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",draw);
apply();
if(document.fonts){ document.fonts.load('16px "Open Sans"').then(draw).catch(()=>{}); document.fonts.ready.then(draw); }
})();
