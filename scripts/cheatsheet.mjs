#!/usr/bin/env node
// Show an Arabic cheatsheet for a common command, fully offline with bundled content.
// Idea adapted from tldr-pages/tldr (content CC-BY-4.0, https://github.com/tldr-pages/tldr,
// 64k stars): concise command examples. The entries here are original Arabic summaries.
// Usage:
//   Run: cheatsheet.mjs COMMAND [--json]
//   Run: cheatsheet.mjs --list
const argv = process.argv.slice(2);

const SHEETS = {
  git: [
    ["git status", "حالة الملفات المعدلة والمجهزة"],
    ["git log --oneline -10", "آخر 10 تعديلات باختصار"],
    ["git diff --staged", "التغييرات المجهزة قبل الحفظ"],
    ["git checkout -b فرع", "إنشاء فرع جديد والانتقال إليه"],
    ["git stash pop", "استرجاع آخر تعديلات مخبأة"],
  ],
  tar: [
    ["tar -czf ملف.tar.gz مجلد/", "ضغط مجلد إلى أرشيف"],
    ["tar -xzf ملف.tar.gz", "فك ضغط أرشيف"],
    ["tar -tzf ملف.tar.gz", "عرض محتويات أرشيف بدون فكه"],
  ],
  find: [
    ["find . -name '*.log'", "البحث عن ملفات بالاسم"],
    ["find . -mtime -1", "ملفات تعدلت خلال يوم"],
    ["find . -size +100M", "ملفات أكبر من 100 ميجا"],
  ],
  ffmpeg: [
    ["ffmpeg -i in.mp4 out.mp3", "استخراج الصوت من فيديو"],
    ["ffmpeg -i in.mp4 -ss 10 -t 30 out.mp4", "قص 30 ثانية تبدأ من الثانية 10"],
    ["ffmpeg -i in.mov -vf scale=1280:-2 out.mp4", "تحويل فيديو بعرض 1280"],
  ],
  docker: [
    ["docker ps", "الحاويات العاملة الآن"],
    ["docker logs -f حاوية", "متابعة سجلات حاوية"],
    ["docker system prune", "حذف الحاويات والصور غير المستخدمة"],
  ],
  grep: [
    ["grep -r نص .", "البحث عن نص في كل الملفات"],
    ["grep -c نص ملف", "عدد مرات ظهور النص"],
    ["grep -v نص ملف", "الأسطر التي لا تحتوي النص"],
  ],
  curl: [
    ["curl -I رابط", "عرض ترويسات الرد فقط"],
    ["curl -o ملف رابط", "تنزيل ملف"],
    ["curl -X POST -d 'a=1' رابط", "إرسال طلب POST ببيانات"],
  ],
  chmod: [
    ["chmod +x سكربت.sh", "جعل ملف قابل للتنفيذ"],
    ["chmod 644 ملف", "صلاحيات قراءة للجميع وكتابة للمالك"],
  ],
  rsync: [
    ["rsync -av مجلد/ نسخة/", "مزامنة مجلد مع الحفاظ على الصلاحيات"],
    ["rsync -av --delete أ/ ب/", "مزامنة كاملة مع حذف الزائد"],
  ],
  ssh: [
    ["ssh user@host", "الاتصال بخادم"],
    ["ssh -L 8080:localhost:80 user@host", "نفق محلي إلى منفذ الخادم"],
  ],
  jq: [
    ["jq '.name' ملف.json", "استخراج حقل من JSON"],
    ["jq '.[] | .id' ملف.json", "حقل من كل عنصر في قائمة"],
    ["jq -c . ملف.json", "ضغط JSON في سطر واحد"],
  ],
  kill: [
    ["kill -9 PID", "إنهاء عملية بالقوة"],
    ["pkill -f اسم", "إنهاء عمليات بالاسم"],
  ],
  du: [
    ["du -sh مجلد", "حجم مجلد باختصار"],
    ["du -h --max-depth=1 | sort -h", "أحجام المجلدات مرتبة"],
  ],
  systemctl: [
    ["systemctl status خدمة", "حالة خدمة"],
    ["systemctl restart خدمة", "إعادة تشغيل خدمة"],
  ],
  npm: [
    ["npm install حزمة", "تثبيت حزمة"],
    ["npm run build", "تشغيل سكربت build"],
    ["npm outdated", "الحزم التي لها تحديثات"],
  ],
};

const cmd = argv.find((a) => !a.startsWith("--"));
if (argv.includes("--list") || !cmd) {
  console.log(`الأوامر المتاحة: ${Object.keys(SHEETS).join("، ")}`);
  process.exit(cmd ? 0 : 1);
}
const sheet = SHEETS[cmd];
if (!sheet) {
  console.error(`لا توجد ورقة لهذا الأمر: ${cmd}`);
  process.exit(1);
}
if (argv.includes("--json")) {
  console.log(JSON.stringify({ command: cmd, entries: sheet.map(([command, desc]) => ({ command, desc })) }, null, 2));
  process.exit(0);
}
console.log(`## ${cmd} — ورقة غش`);
for (const [command, desc] of sheet) console.log(`- \`${command}\` — ${desc}`);
