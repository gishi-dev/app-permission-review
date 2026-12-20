export const fields = { 開く:'view', 進捗を変える:'change', 追加する:'manage', 役割を変える:'manage' };
export const scopes = ['自分の担当分','営業部の全件','なし'];
export const staff = Array.from({length:12}, (_, i) => '社員' + (i + 1));
export const absent = '表に記載なし';
export const missing = '未実施';
export const match = '表どおり';

export function compare(data, op) {
  const target = data.cases.find(c => c.id === op.target);
  const rule = data.roles.find(r => r.role === op.role)?.[fields[op.action]];
  const permit = rule === '可' || (rule === scopes[0] && target.owner === op.employee)
    || (rule === scopes[1] && target.department === '営業部');
  const expected = !rule ? absent : permit ? '許可' : '拒否';
  function difference(result) {
    if (!result) return missing;
    if (!rule) return absent;
    return permit === (result === '通過') ? match : expected + 'のはずが' + result;
  }
  return {...op, rule:rule ?? null, expected, before:difference(op.A), after:difference(op.B)};
}

export function requireValue(ok, message = '項目・値・重複・件数を確認してください。') {
  if (!ok) throw new Error(message);
}

export function clean(value, multiline = false) {
  requireValue(typeof value === 'string' && (multiline || !/[\r\n\u2028\u2029]/.test(value)), '文字列と改行を確認してください。');
  const s = value.normalize('NFKC');
  const secret = /(?:pass(?:word|wd)?|pwd?|パスワード|token|secret)["']?\s*[:=]\s*\S|api[ _-]?(?:key|キー)\s*[：:= ]?\s*\S|authorization["']?(?:\s*[:=]|\s+)\s*\S|-----BEGIN|(?:sk|gh[pousr]|xox[baprs])[-_][\w-]{6,}|AKIA[A-Z0-9]{16}|AIza[\w-]{12,}|<\s*script/i;
  const contact = /@|(?:\d+\.){3}\d+|::|(?:[\da-f]{1,4}:){3,}|(?:\d[\s().+ー−‐-]*){9,}/i;
  // 文の区切りと区別し、英字の接尾辞の前にある句点もドットとして扱う。
  const hosts = s.replace(/。(?=[a-z]{2,}\b)/gi,'.')
    .match(/(?<![\p{L}\p{M}\p{N}_-])(?:[\p{L}\p{M}\p{N}_-]+\.)+\p{L}[\p{L}\p{M}\p{N}-]*/gu) || [];
  requireValue(!secret.test(s) && !contact.test(s) &&
    hosts.every(h => /(^|\.)example\.invalid$/i.test(h)),
    '秘密情報・連絡先・許可範囲外のドメイン・スクリプトに似た入力は保存できません。');
  return value.trim() || null;
}

export function date(value) {
  requireValue(/^[1-9]\d{3}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().startsWith(value), '日付は実在する年月日を YYYY-MM-DD で指定してください。');
  return value;
}

export function parse(source) {
  try {
    return JSON.parse(source);
  } catch {
    throw new Error('JSONの書式を確認してください。');
  }
}

// 項目順や空白だけの変更で判断を解除しないようにする。
export function shape(item, keys) {
  requireValue(item && typeof item === 'object' && !Array.isArray(item)
    && Object.keys(item).length === keys.length && keys.every(k => Object.hasOwn(item,k)));
  return Object.fromEntries(keys.map(k => [k, item[k]]));
}

function rows(list, keys, maximum) {
  requireValue(Array.isArray(list) && list.length && list.length <= maximum);
  return list.map(item => {
    const row = shape(item, keys.split(' '));
    for (const key of Object.keys(row)) {
      if (row[key] !== null && typeof row[key] !== 'number') row[key] = clean(row[key]);
    }
    return row;
  });
}

export function validate(input) {
  shape(input, ['roles','cases','operations']);
  const roles = rows(input.roles,'role view change manage',10);
  const cases = rows(input.cases,'id owner department progress',60);
  const operations = rows(input.operations,'id employee role target action menu A B savedA savedB',60);
  const unique = values => requireValue(new Set(values).size === values.length);
  unique(roles.map(r => r.role));
  unique(cases.map(c => c.id));
  unique(operations.map(o => o.id));
  unique(operations.map(o => JSON.stringify([o.employee,o.role,o.target,o.action])));
  for (const r of roles) {
    requireValue(typeof r.role === 'string' && r.role.length <= 24
      && [r.view,r.change].every(v => [null,...scopes].includes(v))
      && [null,'可','不可'].includes(r.manage), '役割名と権限の範囲を確認してください。');
  }
  for (const c of cases) {
    requireValue(/^[SK][1-9]\d{0,2}$/.test(c.id) && staff.includes(c.owner)
      && ['営業部','別の部'].includes(c.department) && c.progress === '商談中');
  }
  for (const op of operations) {
    requireValue(Number.isSafeInteger(op.id) && op.id > 0 && op.id <= 999
      && staff.includes(op.employee) && roles.some(r => r.role === op.role)
      && ['表示','非表示',null].includes(op.menu) && Object.hasOwn(fields,op.action)
      && (fields[op.action] === 'manage' ? op.target === '利用者管理' : cases.some(c => c.id === op.target)),
      '操作番号・社員・役割・対象・操作の組み合わせを確認してください。');
    for (const v of ['A','B']) {
      const saved = op['saved'+v];
      requireValue(['通過','拒否',null].includes(op[v]) && (saved === null ||
        (op[v] && op.target !== '利用者管理' && ['商談中','完了','保留'].includes(saved))));
    }
  }
  return {roles,cases,operations};
}

export function validateIdeas(input, context) {
  shape(input,['context','suggestions']);
  requireValue(JSON.stringify(input.context) === JSON.stringify(context),
    '入力・改訂・版が一致しません。現在の指示を使ってください。');
  const list = input.suggestions;
  requireValue(Array.isArray(list) && list.length === context.data.operations.length);
  return context.data.operations.map(({id}) => {
    const item = shape(list.find(x => x?.id === id), ['id','proposal','draft']);
    const proposal = clean(item.proposal,true);
    const draft = clean(item.draft,true);
    requireValue(proposal && draft, '全操作の提案と下書きが必要です。');
    return {id,proposal,draft};
  });
}

export function csv(report) {
  const lines = [[report.title]];
  // 各節を独立した表にし、複合欄はJSONで保持する。
  for (const [name, value] of Object.entries(report)) {
    if (name === 'title') continue;
    if (!Array.isArray(value)) {
      lines.push([name,value]);
      continue;
    }
    const keys = [...new Set(value.flatMap(row => Object.keys(row)))];
    lines.push([name,...keys]);
    value.forEach(row => lines.push([name,...keys.map(k => row[k])]));
  }
  function quote(value) {
    const text = value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    return '"' + text.replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""') + '"';
  }
  return lines.map(line => line.map(quote).join(',')).join('\r\n');
}
