// Google Apps Script у Gmail власника (script.google.com, проект «читать почту для выписки»).
// Раз на годину шукає лист Приватбанку «…історія операцій готова!» (info@pb.ua), бере посилання з кнопки
// «Завантажити історію», качає xlsx і надсилає на /api/statement.
// Властивість скрипта STATEMENT_TOKEN = змінна STATEMENT_TOKEN у Vercel. Запуск: функція setup().
const SITE = 'https://kolya-oblik.vercel.app/api/statement';
const QUERY = 'from:info@pb.ua newer_than:30d -label:oblik-zavantazheno -label:oblik-pomylka';

function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkStatements').timeBased().everyHours(1).create();
  checkStatements();
}

function checkStatements() {
  const token = PropertiesService.getScriptProperties().getProperty('STATEMENT_TOKEN');
  if (!token) throw new Error('Не задано STATEMENT_TOKEN у властивостях скрипта');
  const done = label('oblik-zavantazheno'), bad = label('oblik-pomylka');
  GmailApp.search(QUERY, 0, 20).forEach(thread => {
    if (!/історі[яю] операцій/i.test(thread.getFirstMessageSubject())) return;
    let result = 'none';
    thread.getMessages().forEach(m => {
      const link = downloadLink(m.getBody());
      if (!link) { console.log('Немає посилання:', m.getSubject()); return; }
      const file = UrlFetchApp.fetch(link, { followRedirects: true, muteHttpExceptions: true });
      const bytes = file.getBlob().getBytes();
      if (file.getResponseCode() !== 200 || bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
        console.log('Посилання віддало не xlsx:', file.getResponseCode(), String(file.getHeaders()['Content-Type'] || ''), file.getContentText().slice(0, 200));
        if (result !== 'sent') result = 'bad';
        return;
      }
      const res = UrlFetchApp.fetch(SITE, {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ filename: 'privat-' + m.getDate().toISOString().slice(0, 10) + '.xlsx', data: Utilities.base64Encode(bytes) }),
      });
      console.log(m.getSubject(), res.getResponseCode(), res.getContentText().slice(0, 300));
      if (res.getResponseCode() === 200) result = 'sent';
      else if (res.getResponseCode() === 422) { if (result !== 'sent') result = 'bad'; }
      else result = 'retry';
    });
    if (result === 'sent') thread.addLabel(done);
    else if (result === 'bad') thread.addLabel(bad);
  });
}

function downloadLink(html) {
  const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map(a => ({ href: a[1].replace(/&amp;/g, '&'), text: a[2].replace(/<[^>]+>/g, '').trim() }));
  const btn = links.find(l => /завантажити/i.test(l.text));
  return btn ? btn.href : null;
}

function label(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}
