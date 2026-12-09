# BulkMail

## Title
BulkMail: Personalised Bulk Email Sender

## Short description (for a project card)
Send one email to hundreds of people from an Excel or CSV list. Each person gets their own mail, with their own name in it, sent from your Gmail.

## Description
BulkMail is a full-stack web app for sending the same email to many people, such as a college department inviting 150 students to a workshop. Drop in an Excel or CSV file and BulkMail finds the email and name columns by itself, skips duplicates and marks addresses that are not valid. Write the message once with {{name}} and {{email}} placeholders, check a live preview of the mail for each person, and send. Every person gets their own copy, so nobody sees the other addresses.

Sending runs in the background with live progress. Afterwards you see what was delivered and what failed (and why), retry the failed ones, and find every past mail in the Sent tab.

Users connect their own Gmail with an App Password. It is checked once and stored only in their browser; the server uses it for the send and never saves or logs it. The interface follows Apple's design style, with an animated 3D envelope icon, and works on phones.

## Key features
- Excel / CSV upload with automatic email and name column detection
- Duplicate and invalid-address checks with one-click cleanup
- Personalised mails with {{name}} and {{email}}
- Live inbox-style preview for each recipient
- Background sending (3 at a time, rate-limited) with live progress
- Delivery report: failed addresses with reasons, retry, CSV export
- Sent history with "Use again"
- Connect your own Gmail; login saved only in the browser
- Test mode, optional access key, per-IP rate limiting
- Apple-style responsive UI with a 3D animated envelope icon and opening animation

## Tech used
- Frontend: React 19, Vite 8, Tailwind CSS 4, Axios, SheetJS (xlsx)
- Backend: Node.js 22, Express 5, Nodemailer 10 (Gmail SMTP)
- Database: MongoDB with Mongoose 9 (optional, falls back to memory)
- Tools: ESLint 10, Git and GitHub

Tags: React · Vite · Tailwind CSS · Node.js · Express · Nodemailer · MongoDB · Mongoose · SheetJS · REST API

## Links
- GitHub: https://github.com/BALASUBRAMANIYAN-S/bulk-mail-application
- Live: (add your link)

## Images (in the images folder)
| File | Shows |
|---|---|
| 01-opening-animation.png | Opening screen with the 3D envelope icon (good cover image) |
| 02-connect-gmail.png | Connect your Gmail |
| 03-recipients.png | Excel list loaded, invalid address flagged |
| 04-message.png | Writing the message |
| 05-preview.png | Live preview for one person |
| 06-full-page.png | The whole New Message page |
| 07-sending.png | Sending with progress |
| 08-sent.png | All delivered |
| 09-sent-history.png | Sent history with a delivery report |
| 10-mobile.png, 11-mobile-preview.png | Phone view |

The screenshots use demo data (made-up names and addresses).
