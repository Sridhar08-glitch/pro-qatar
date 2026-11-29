# Integrations Setup Guide

Configure each external integration via the staff dashboard: **Settings > Integrations**.

All credentials are stored in the database and applied immediately — no server restart needed. Never commit credentials to git.

---

## 1. MyFatoorah (Payment Gateway)

MyFatoorah is the primary payment gateway. It supports both a sandbox (test) and a live environment.

### 1.1 Get your credentials

1. Register at [https://myfatoorah.com](https://myfatoorah.com) and log in to the merchant portal.
2. Go to **Settings > API Keys** and copy your **API Token**.
3. For sandbox testing, use the separate sandbox portal: [https://demo.myfatoorah.com](https://demo.myfatoorah.com) — it has its own API token.

### 1.2 Configure in the staff dashboard

| Field | Value |
|-------|-------|
| Sandbox mode | Enable for testing; disable when ready for live payments |
| Merchant API key | Paste the API token from the portal |
| Webhook URL | Must be exactly: `https://yourdomain.com/api/v1/billing/webhooks/myfatoorah/` |

Replace `yourdomain.com` with your actual domain. The URL must be HTTPS — MyFatoorah will not send to HTTP.

### 1.3 Register the webhook in MyFatoorah

1. In the MyFatoorah portal go to **Settings > Webhooks**.
2. Add a new webhook with the URL above.
3. Select all payment events (payment succeeded, payment failed, refund).
4. Save. MyFatoorah will send a test ping — confirm it shows as received in your backend logs.

### 1.4 Test transaction steps

1. Enable sandbox mode in the staff dashboard.
2. Log in as a client user and go to **Billing**.
3. Initiate a payment for any service.
4. Use a MyFatoorah sandbox test card. Common sandbox cards provided by MyFatoorah:
   - Visa: `4111111111111111`, expiry any future date, CVV `123`
   - MasterCard: `5111111111111118`, same expiry/CVV pattern
   - Check the MyFatoorah sandbox documentation for the current list.
5. Complete the payment flow.
6. Confirm the payment shows as **Paid** in the staff billing view.
7. Confirm the webhook callback appears in backend logs (check `DEBUG` level logs or the audit trail).

---

## 2. SkipCash (Payment Gateway — Alternative)

SkipCash is a Qatar-based payment option.

### 2.1 Get your credentials

1. Register at [https://skipcash.app](https://skipcash.app) for a merchant account.
2. From your merchant dashboard, copy:
   - **Merchant Key** (also called Client ID)
   - **Secret Key**

### 2.2 Configure in the staff dashboard

| Field | Value |
|-------|-------|
| Merchant key | Your SkipCash Client ID |
| Secret key | Your SkipCash Secret Key |
| Webhook URL | Must be exactly: `https://yourdomain.com/api/v1/billing/webhooks/skipcash/` |

Register the webhook URL in the SkipCash merchant dashboard under **Settings > Webhooks**, the same way as MyFatoorah.

---

## 3. PayTabs (Payment Gateway — Alternative)

PayTabs supports multiple regional profiles.

### 3.1 Get your credentials

1. Register at [https://www.paytabs.com](https://www.paytabs.com).
2. From the merchant dashboard, copy:
   - **PT2 Profile ID** (a numeric ID for your payment page)
   - **Server Key** (a long alphanumeric key for API calls)

### 3.2 Region setting

Qatar merchants use the UAE region code in PayTabs. Set the region field to:

```
ARE
```

Do not use `SAU` (Saudi Arabia) or `QAT` — PayTabs routes Qatar transactions through the UAE region (`ARE`).

### 3.3 Configure in the staff dashboard

| Field | Value |
|-------|-------|
| PT2 Profile ID | Your numeric profile ID |
| Server key | Your server key |
| Region | `ARE` |

---

## 4. SMTP Email

The platform uses SMTP for transactional emails (confirmations, reminders, password resets).

### 4.1 Configure in the staff dashboard

| Field | Guidance |
|-------|---------|
| SMTP host | Your mail server hostname, e.g. `smtp.gmail.com` or `mail.yourdomain.com` |
| Port | `587` for TLS (recommended), `465` for SSL, `25` for plain (not recommended) |
| Username | The email address used to authenticate, e.g. `noreply@yourdomain.com` |
| Password | The SMTP password or app-specific password |
| Use TLS | Enable if using port 587 |
| Use SSL | Enable if using port 465; do not enable both TLS and SSL at the same time |
| From address | The address that will appear as the sender, e.g. `ProQatar <noreply@yourdomain.com>` |

### 4.2 Test with management command

After saving, SSH into the server and run:

```bash
python manage.py send_test_email your@email.com
```

This sends a test email to the address you specify. Check your inbox (and spam folder). If delivery fails, the command will print the SMTP error.

**Common issues:**
- Gmail requires an App Password if 2FA is enabled — a regular password will be rejected.
- Port 587 with TLS is the most compatible combination across providers.
- Some providers require the "from" address to match the authenticated username exactly.

---

## 5. WhatsApp Cloud API (Meta)

The platform can send WhatsApp notifications for reminders and status updates.

### 5.1 Prerequisites

You need a Meta Business account with WhatsApp Cloud API access:
1. Go to [https://developers.facebook.com](https://developers.facebook.com) and create or open your app.
2. Add the **WhatsApp** product.
3. Set up a phone number and obtain a permanent access token (temporary tokens expire).

### 5.2 Configure in the staff dashboard

| Field | Value |
|-------|-------|
| Phone number ID | The numeric ID of your WhatsApp phone number (shown in the Meta developer console under WhatsApp > Phone Numbers) |
| Access token | Your permanent system user access token |
| Webhook verify token | A secret string you choose — you will enter the same string in the Meta webhook configuration to prove ownership |
| Template: document reminder | The exact name of your approved "document expiring" message template in Meta |
| Template: payment receipt | The exact name of your approved "payment received" message template in Meta |

### 5.3 Register webhook in Meta

1. In the Meta developer console go to **WhatsApp > Configuration > Webhooks**.
2. Set the callback URL to: `https://yourdomain.com/api/v1/notifications/webhooks/whatsapp/`
3. Set the verify token to match what you entered in the staff dashboard.
4. Click **Verify and Save**.

### 5.4 Template names

WhatsApp only allows sending pre-approved templates to users. Create and get approval for templates in **Meta Business Suite > WhatsApp Manager > Message Templates**. The template names are case-sensitive — enter them exactly as approved.

---

## 6. SMS / Twilio

The platform supports SMS for OTP codes and notifications.

### 6.1 Get your credentials

1. Register at [https://www.twilio.com](https://www.twilio.com).
2. From the Twilio Console dashboard, copy:
   - **Account SID**
   - **Auth Token**
3. Buy or provision a phone number from **Phone Numbers > Manage > Buy a Number**.

### 6.2 Configure in the staff dashboard

| Field | Value |
|-------|-------|
| Account SID | Your Twilio Account SID |
| Auth token | Your Twilio Auth Token |
| From number | Your Twilio number in E.164 format, e.g. `+12345678901` |

**Note for Qatar delivery:** Twilio's ability to deliver to Qatari numbers (`+974`) depends on your account's enabled destinations. Verify Qatar is enabled under **Messaging > Settings > Geo Permissions** in the Twilio console.

---

## 7. OCR (Document Text Extraction)

OCR is used to extract text from uploaded documents (passports, QIDs) for auto-fill.

### 7.1 Options

**Option A — Tesseract (self-hosted, free)**

1. Install Tesseract on the server:
   ```bash
   sudo apt-get install tesseract-ocr tesseract-ocr-ara
   ```
2. Find the binary path:
   ```bash
   which tesseract
   # typically /usr/bin/tesseract
   ```
3. In the staff dashboard, set **Tesseract binary path** to `/usr/bin/tesseract`.
4. Enable Arabic language pack by ensuring `tesseract-ocr-ara` is installed.

**Option B — Stub (default, no OCR)**

Leave the Tesseract path blank. The platform will accept document uploads without attempting text extraction. Staff will enter details manually.

---

## 8. S3-Compatible Storage

By default the platform stores uploaded files on the local filesystem. For production, configure an S3-compatible object store (AWS S3, DigitalOcean Spaces, Cloudflare R2, MinIO, etc.).

### 8.1 Configure in the staff dashboard

| Field | Value |
|-------|-------|
| Endpoint URL | The base URL of your storage provider, e.g. `https://s3.amazonaws.com` or `https://sgp1.digitaloceanspaces.com`. Leave blank for AWS S3 (it uses the default AWS endpoint). |
| Access key | Your storage access key ID |
| Secret key | Your storage secret access key |
| Bucket name | The name of the bucket you created for this platform |
| Region | The region code where the bucket lives, e.g. `me-south-1` for AWS Bahrain, `sgp1` for DigitalOcean Singapore |

### 8.2 Bucket configuration

Before configuring:
1. Create a private bucket (block all public access).
2. Create an IAM user or access key with read/write permission only on that bucket.
3. Do not make the bucket public — files are served via signed URLs that expire after 5 minutes.

---

## Refund Test Procedure

Complete this after MyFatoorah sandbox is configured and a test payment has been made (see Section 1.4).

### Prerequisites

- Sandbox mode is enabled in MyFatoorah settings.
- At least one test payment has been completed successfully.
- You are logged in as a staff user with billing permissions.

### Steps

1. In the staff dashboard go to **Billing > Payments**.
2. Find the test payment you made.
3. Click on the payment to open the detail view.
4. Click **Issue Refund**.
5. The refund dialog opens. It will show:
   - The original payment amount
   - A field for refund amount (defaults to full amount)
   - An optional reason field
6. Leave the amount as the full payment amount for a full refund test.
7. Enter a reason (e.g. "Test refund").
8. Click **Confirm Refund**.
9. Confirm the following:
   - The payment status changes to **Refunded** in the staff view.
   - The refund appears in the MyFatoorah sandbox merchant portal under transaction history.
   - The webhook callback for the refund event appears in the backend logs.
   - The client's billing view shows the refund (log in as the client user to verify).

### Troubleshooting

- If the refund button is greyed out, check that sandbox mode is enabled — live refunds require manual confirmation.
- If the refund fails with an API error, check that the MyFatoorah API token has refund permissions enabled in the portal.
- If the webhook is not received, verify the webhook URL is registered correctly and the server is reachable from the internet (not localhost).
