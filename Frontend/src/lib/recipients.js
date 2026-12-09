export const EMAIL_RE = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[a-z]{2,}$/i;
const FIND_EMAIL = /[^\s@<>(),;:"'[\]]+@[^\s@<>(),;:"'[\]]+\.[a-z]{2,}/i;

let nextId = 1;
export const makeEntry = (email, name = '') => ({ id: nextId++, email: email.trim(), name: name.trim(), valid: EMAIL_RE.test(email.trim()) });

const cleanName = (s) => s.replace(/[<>"']/g, '').replace(/\s+/g, ' ').trim();

/**
 * Pasted text: addresses split by new lines, commas or semicolons.
 * "Arun Kumar <arun@gmail.com>" keeps the name too.
 */
export const parseText = (text) =>
  text
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const found = part.match(FIND_EMAIL);
      if (!found) return makeEntry(part);
      return makeEntry(found[0], cleanName(part.replace(found[0], '')));
    });

const looksLikeEmail = (v) => EMAIL_RE.test(String(v).trim());

/**
 * Excel or CSV file: finds the email column by its heading ("Email", "E-mail", "Mail id"…)
 * or, without headings, by the column that holds the most addresses. A "Name" column is used for {{name}}.
 */
export const parseFile = async (file) => {
  if (/\.txt$/i.test(file.name)) return { rows: parseText(await file.text()), sheet: null, column: null };

  const XLSX = await import('xlsx'); // loaded only when a file is added
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '', blankrows: false, raw: false });
  if (!rows.length) return { rows: [], sheet: sheetName, column: null };

  const width = Math.max(...rows.map((r) => r.length));
  const head = rows[0].map((c) => String(c).trim().toLowerCase());
  let emailCol = head.findIndex((h) => /^(e-?mail|mail)( ?(id|address))?s?$|email/.test(h));
  const hasHeader = emailCol >= 0 || (head.some((h) => /name/.test(h)) && !head.some(looksLikeEmail));

  if (emailCol < 0) {
    // no heading: pick the column with the most addresses
    let best = -1;
    for (let c = 0; c < width; c++) {
      const count = rows.filter((r) => looksLikeEmail(r[c] ?? '')).length;
      if (count > best) {
        best = count;
        emailCol = c;
      }
    }
  }

  let nameCol = hasHeader ? head.findIndex((h) => /^(full ?)?name$|^student name$|^customer name$/.test(h)) : -1;
  if (hasHeader && nameCol < 0) nameCol = head.findIndex((h, i) => i !== emailCol && /name/.test(h));
  const firstCol = hasHeader ? head.findIndex((h) => /^first ?name$/.test(h)) : -1;
  const lastCol = hasHeader ? head.findIndex((h) => /^(last ?name|surname)$/.test(h)) : -1;

  const body = hasHeader ? rows.slice(1) : rows;
  const list = body
    .map((r) => {
      const email = String(r[emailCol] ?? '').trim();
      if (!email) return null;
      let name = nameCol >= 0 ? String(r[nameCol] ?? '') : '';
      if (!name && firstCol >= 0) name = `${r[firstCol] ?? ''} ${lastCol >= 0 ? r[lastCol] ?? '' : ''}`;
      return makeEntry(email, cleanName(name));
    })
    .filter(Boolean);

  return {
    rows: list,
    sheet: sheetName,
    column: hasHeader ? String(rows[0][emailCol]) : `column ${XLSX.utils.encode_col(emailCol)}`,
    nameColumn: nameCol >= 0 ? String(rows[0][nameCol]) : firstCol >= 0 ? 'first / last name' : null,
  };
};

/** adds new entries to the list, skipping addresses already in it */
export const mergeRecipients = (current, incoming) => {
  const seen = new Set(current.map((r) => r.email.toLowerCase()));
  const added = [];
  let duplicates = 0;
  for (const r of incoming) {
    const key = r.email.toLowerCase();
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    added.push(r);
  }
  return { list: [...current, ...added], added: added.length, duplicates, invalid: added.filter((r) => !r.valid).length };
};

/** {{name}} and {{email}}, the same way the server fills them */
export const fillTemplate = (text, r) =>
  text.replace(/([ \t]*)\{\{\s*name\s*\}\}/gi, (_, space) => (r?.name ? `${space}${r.name}` : '')).replace(/\{\{\s*email\s*\}\}/gi, r?.email || '');

export const toCsv = (rows) =>
  ['email,name', ...rows.map((r) => [r.email, r.name || ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');

export const downloadFile = (text, name, type = 'text/csv') => {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
