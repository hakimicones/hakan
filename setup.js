// Interactive setup script to create .env safely without external dependencies.
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ENV_PATH = path.join(__dirname, '.env');
const STAGING_URL = 'https://api.b2b.dev.volz.app/v1/';
const PROD_URL = 'https://api.b2b.volz.app/v1/';

function createPrompt() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = (question) =>
    new Promise((resolve) => rl.question(question, (answer) => resolve(answer.trim())));

  // Hide typed characters when asking for secrets on an interactive TTY.
  const askHidden = (question) =>
    new Promise((resolve) => {
      if (!process.stdin.isTTY) {
        return rl.question(question, (answer) => resolve(answer.trim()));
      }
      process.stdout.write(question);
      const echo = rl._writeToOutput;
      rl._writeToOutput = () => {}; // readline n'affiche plus rien pendant la saisie
      rl.question('', (answer) => {
        rl._writeToOutput = echo;
        process.stdout.write('\n');
        resolve(answer.trim());
      });
    });

  return { ask, askHidden, close: () => rl.close() };
}

function isSafeSingleQuoted(value) {
  return value.length > 0 && !/['\r\n]/.test(value);
}

(async () => {
  const prompt = createPrompt();
  try {
    if (fs.existsSync(ENV_PATH)) {
      console.log('ملف .env موجود مسبقاً. احذفه أولاً إن أردت الإعداد من جديد.');
      return;
    }

    let partnerId = '';
    while (!isSafeSingleQuoted(partnerId)) {
      partnerId = await prompt.ask('VOLZ_PARTNER_ID (مطلوب): ');
      if (!isSafeSingleQuoted(partnerId)) {
        console.log('أدخل قيمة صحيحة غير فارغة وبدون علامة اقتباس مفردة أو أسطر جديدة.');
      }
    }

    let secret = '';
    while (!isSafeSingleQuoted(secret)) {
      secret = await prompt.askHidden('VOLZ_SECRET (مطلوب، الإدخال مخفي): ');
      if (!isSafeSingleQuoted(secret)) {
        console.log('أدخل قيمة صحيحة غير فارغة وبدون علامة اقتباس مفردة أو أسطر جديدة.');
      }
    }

    const envChoice = (await prompt.ask('البيئة: [1] اختبار Staging (افتراضي) / [2] إنتاج Production : ')) || '1';
    if (!['1', '2'].includes(envChoice)) {
      console.log('اختيار غير صحيح، تم الإلغاء.');
      return;
    }
    const baseUrl = envChoice === '2' ? PROD_URL : STAGING_URL;

    let adminPassword = '';
    while (adminPassword.length < 10 || /['"\\#\s$`]/.test(adminPassword)) {
      adminPassword = await prompt.askHidden(
        'كلمة مرور الإدارة (10 أحرف على الأقل، بدون مسافات أو \' " \\ # $ `): '
      );
    }

    let markup = NaN;
    while (!Number.isFinite(markup) || markup < 0) {
      const raw = (await prompt.ask('هامش الربح بالدينار MARKUP_DZD (0): ')) || '0';
      markup = Number(raw);
      if (!Number.isFinite(markup) || markup < 0) {
        console.log('أدخل رقماً صحيحاً أكبر من أو يساوي 0.');
      }
    }

    const lines = [
      `VOLZ_PARTNER_ID='${partnerId}'`,
      `VOLZ_SECRET='${secret}'`,
      `VOLZ_BASE_URL=${baseUrl}`,
      `ADMIN_PASSWORD='${adminPassword}'`,
      `MARKUP_DZD=${Math.round(markup)}`,
      'HOST=127.0.0.1',
      'TRUST_PROXY=0',
      'SCAN_RETENTION_DAYS=30',
      'OPTION_ON_ORDER=1',
      '',
    ];

    fs.writeFileSync(ENV_PATH, lines.join('\n'), { mode: 0o600 });
    console.log(`\nتم إنشاء .env بنجاح (البيئة: ${envChoice === '2' ? 'Production' : 'Staging'}).`);
    console.log('ملاحظة: الحجز لدى Volz يبقى معطلاً حتى تضبط VOLZ_PAYMENT_METHOD و VOLZ_CITY_ID و VOLZ_IMMEDIATE_PROCESSING.');
    console.log('شغّل الخادم الآن:  npm start');
  } finally {
    prompt.close();
  }
})();
