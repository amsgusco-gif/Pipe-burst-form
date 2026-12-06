# Pipe-burst-form

ระบบบันทึกท่อแตก/ท่อรั่ว ของระบบประปานิคมอุตสาหกรรม GUSCO 14 แห่ง

- แจ้งเหตุใหม่: เลือกหน่วยงานและระบุพิกัดบนแผนที่
- บันทึกผลการซ่อม: ต้องอ้างอิงเลขที่การแจ้งเหตุครั้งแรก
- Dashboard
- เอกสารที่อัปโหลด
- เข้าสู่ระบบแยกตามหน่วยงาน (Admin เห็นทุกหน่วยงาน)

**เปิดใช้งาน:** https://script.google.com/macros/s/AKfycbw-5cpEy3GCrbZ73SNSapCgQKyMcnIZZcZa4RhgR7e8pKdJtJ_uKeta4jECjoE-1CLX/exec

| หน้า | ลิงก์ |
|---|---|
| แจ้งเหตุใหม่ | [เปิด](https://script.google.com/macros/s/AKfycbw-5cpEy3GCrbZ73SNSapCgQKyMcnIZZcZa4RhgR7e8pKdJtJ_uKeta4jECjoE-1CLX/exec) |
| บันทึกผลการซ่อม | [เปิด](https://script.google.com/macros/s/AKfycbw-5cpEy3GCrbZ73SNSapCgQKyMcnIZZcZa4RhgR7e8pKdJtJ_uKeta4jECjoE-1CLX/exec?page=repair) |
| Dashboard | [เปิด](https://script.google.com/macros/s/AKfycbw-5cpEy3GCrbZ73SNSapCgQKyMcnIZZcZa4RhgR7e8pKdJtJ_uKeta4jECjoE-1CLX/exec?page=dashboard) |

## โครงสร้าง

```
index.html        หน้าเว็บสำหรับ GitHub Pages (ครอบแอป Apps Script ไว้)
favicon.svg
apps-script/      สำเนาซอร์สโค้ดของแอป (ตัวจริงรันบน Google Apps Script)
  Code.gs
  Index.html
  Styles.html
  Script.html
```

ข้อมูลทั้งหมดเก็บใน Google Sheet "Pipe leak" ส่วนไฟล์แนบเก็บใน Google Drive โฟลเดอร์ "ไฟล์แนบท่อแตก/<หน่วยงาน>"
**ใน repo นี้ไม่มีข้อมูลหรือรหัสผ่านของผู้ใช้**

## เปิด GitHub Pages

1. Settings > Pages
2. Source: Deploy from a branch
3. Branch: main / (root) แล้วกด Save
4. รอ 1–2 นาที หน้าเว็บจะอยู่ที่ https://<ชื่อผู้ใช้>.github.io/Pipe-burst-form/
   - เปิดหน้าเฉพาะได้ด้วย ?page=repair หรือ ?page=dashboard

## อัปเดตโค้ด

1. แก้ไฟล์ใน Apps Script ให้ครบทั้ง 4 ไฟล์ (เวอร์ชัน APP_VERSION ต้องตรงกัน)
2. ไปที่ Deploy > Manage deployments > แก้ไข > New version
   - ถ้าแก้ deployment เดิม ลิงก์ /exec จะไม่เปลี่ยน และไม่ต้องแก้ index.html
3. คัดลอกไฟล์ทั้ง 4 มาทับในโฟลเดอร์ apps-script/ เพื่อเก็บประวัติไว้

## หมายเหตุ

- ถ้าหน้าใน GitHub Pages ไม่แสดง หรือปุ่มระบุตำแหน่ง GPS ใช้ไม่ได้ ให้กดปุ่ม "เปิดเต็มหน้าจอ" ที่มุมขวาล่าง
  - บางเบราว์เซอร์ไม่อนุญาตให้ใช้ตำแหน่งในหน้าที่ฝังไว้
- หากต้องการเก็บ repo เป็น Private:
  - GitHub Pages ของ repo Private ต้องใช้แพ็กเกจที่เสียเงิน
  - ถ้าใช้บัญชีฟรี ให้เป็น Public ได้ เพราะใน repo ไม่มีข้อมูลลับ
- สำเนาโค้ดใน apps-script/ ซ่อนข้อมูลจริงไว้ (ID ของชีต, อีเมลและรหัสผ่านเริ่มต้นของ Admin เป็นค่าตัวอย่าง)
  - ถ้าจะนำไปติดตั้งใหม่ ให้แก้ SPREADSHEET_ID และ DEFAULT_ADMINS ใน Code.gs ก่อน
