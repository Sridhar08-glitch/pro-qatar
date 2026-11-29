# Device Testing Checklist

Test each scenario on a real physical device — do not use browser DevTools device emulation for these tests. Emulation does not reproduce camera access, touch events, or RTL rendering accurately.

**Demo account for all client-facing tests:** `hamad.demo@example.com`

---

## 1. Document Upload via Camera

Verify that a client can photograph a document with their phone camera and upload it successfully, and that the backend's magic-byte (file type) check accepts a real JPEG from a phone camera.

### iOS Safari

**Device:** iPhone (any model running iOS 15 or later), Safari browser

- [ ] Sign in as `hamad.demo@example.com`
- [ ] Navigate to **Requests**
- [ ] Open any existing request
- [ ] Tap **Upload document** (or the upload icon on a pending document)
- [ ] When the file picker or action sheet appears, select **Take Photo** (not "Photo Library")
- [ ] The device camera opens — take a photo of any document or piece of paper
- [ ] Confirm the photo in the iOS camera UI
- [ ] Verify the upload progress indicator appears
- [ ] Verify the upload completes without an error message
- [ ] Verify the document status changes to "uploaded" or "pending review" in the request view
- [ ] Expected result: upload succeeds; the backend magic-byte check passes for JPEG (the platform checks the actual file header, not just the `.jpg` extension)

**Known issue to watch:** iOS Safari may send the file with MIME type `image/jpeg` but some older iOS versions send `application/octet-stream`. The backend should accept the file based on its magic bytes (`FF D8 FF`) regardless of the stated MIME type. If the upload fails with a file-type error, note the iOS and Safari version.

### Android Chrome

**Device:** Android phone (Android 10 or later), Chrome browser

- [ ] Sign in as `hamad.demo@example.com`
- [ ] Navigate to **Requests**
- [ ] Open any existing request
- [ ] Tap **Upload document**
- [ ] When the file picker appears, select **Camera** (the option to take a new photo, not select from gallery)
- [ ] The device camera opens — take a photo
- [ ] Confirm the photo
- [ ] Verify the upload completes without error
- [ ] Verify the document status updates in the request view
- [ ] Expected result: upload succeeds; magic-byte check passes for JPEG

---

## 2. E-Signature on Touchscreen

Verify that a client can draw their signature on a touch device using their finger, and that the submission succeeds and produces a verifiable record hash.

**Device:** Any smartphone or tablet (iOS or Android)

- [ ] Sign in as `hamad.demo@example.com`
- [ ] Navigate to **Trust & Signatures** (in the personal dashboard menu)
- [ ] If there is no pending signature request, ask a staff user to create a new authorisation request for this account first
- [ ] Open a pending signature request (status: "Needs your signature")
- [ ] Read the full document text (scroll to the bottom)
- [ ] Tap the **Draw** method
- [ ] The signature canvas appears — draw a signature using your finger on the touchscreen
- [ ] Verify the drawn lines appear smoothly on the canvas (no lag or dropped strokes)
- [ ] Check the acceptance checkbox: "I have read this document and authorise ProQatar..."
- [ ] Enter your ID number (QID or passport) in the identity field
- [ ] Tap **Sign & Submit**
- [ ] Verify the submission succeeds (the page shows "Signed" status or a confirmation message)
- [ ] Verify a **record hash (SHA-256)** appears on the signed record detail view
- [ ] Tap **Open signed record** to view the certificate
- [ ] Verify all integrity checks show as passed (content, record, seal, signature image)

**What to look for:**
- The canvas must be touch-responsive; pinch-to-zoom should not interfere with drawing
- The hash must be a 64-character hex string
- All four integrity checks (content, record, seal, signature image) must show as passed

---

## 3. Arabic RTL Layout on Device

Verify that the Arabic locale renders correctly on a real device: right-to-left text alignment, mirrored navigation, and correct number direction. Do not use DevTools emulation — RTL bugs often only appear on real hardware.

**Device:** Any smartphone (iOS or Android)

- [ ] Sign in as `hamad.demo@example.com`
- [ ] Open the language/locale switcher (typically in the top navigation or profile menu)
- [ ] Switch the language to **Arabic**
- [ ] Verify the page reloads or updates to Arabic

**Text direction:**
- [ ] All body text is right-aligned
- [ ] Paragraphs flow from right to left
- [ ] Arabic numerals (or Eastern Arabic numerals) are used where appropriate
- [ ] English words embedded in Arabic text (e.g. brand names) are still left-to-right within the RTL flow

**Navigation mirroring:**
- [ ] The main navigation sidebar or bottom bar is mirrored (items that were on the left are now on the right)
- [ ] Back arrows and chevrons point in the correct direction for RTL (pointing right to go "back")
- [ ] Modal dialogs open from the correct side

**Forms:**
- [ ] Input fields in forms are right-aligned for Arabic text entry
- [ ] Placeholder text is right-aligned
- [ ] Buttons and labels within forms are RTL

**Numbers:**
- [ ] Dates display correctly in the Arabic locale
- [ ] Currency amounts are readable and in correct order

**Specific screens to check:**
- [ ] Login page
- [ ] Requests list
- [ ] Request detail page (with document list)
- [ ] Trust & Signatures page
- [ ] Government Updates page

---

## 4. Payment Flow (Requires Phase 6 Credentials First)

This test can only be performed after the MyFatoorah sandbox credentials are configured (see `integrations-setup.md`, Section 1).

**Prerequisite:** MyFatoorah sandbox mode is enabled and sandbox API key is saved.

**Device:** Any smartphone

- [ ] Sign in as `hamad.demo@example.com`
- [ ] Navigate to **Billing** or initiate a service request that has a payment step
- [ ] Tap **Pay** or **Proceed to payment**
- [ ] The MyFatoorah payment page or embedded form opens
- [ ] Enter a MyFatoorah sandbox test card:
   - Visa: `4111 1111 1111 1111`
   - Expiry: any future date (e.g. `12/28`)
   - CVV: `123`
   - Name: any name
   - (Check the MyFatoorah sandbox documentation for the current test card list if these do not work)
- [ ] Submit the payment
- [ ] Verify the payment success page appears with a reference number
- [ ] Verify the payment shows as **Paid** in the client's billing view
- [ ] Log in to the staff dashboard and verify the payment appears in **Billing > Payments**
- [ ] Verify the webhook callback was received: check backend logs for a `myfatoorah webhook received` or similar log line
- [ ] Verify the payment status in the staff view matches what the client sees

---

## 5. Camera on Staff New Request

Verify that a staff user can upload a document via phone camera when creating a request on behalf of a client.

**Prerequisite:** A staff user account with permission to create requests.

**Device:** Any smartphone (iOS or Android)

- [ ] Sign in as a staff user
- [ ] Navigate to **Requests** or **Queue**
- [ ] Tap **New Request**
- [ ] Fill in the client and service fields
- [ ] When the form reaches the document upload step, tap the upload area
- [ ] Select **Camera** (take a new photo)
- [ ] Photograph a test document
- [ ] Confirm the photo
- [ ] Verify the document upload completes
- [ ] Submit the new request
- [ ] Verify the request appears in the queue with the uploaded document attached
- [ ] Navigate to **Document Review** in the staff dashboard
- [ ] Verify the uploaded document appears in the review queue with status "pending review"
- [ ] Tap the document to open it and verify the image renders correctly

---

## Sign-off

| Test | Device | OS version | Browser | Result | Tester | Date |
|------|--------|-----------|---------|--------|--------|------|
| Document upload — iOS Safari | | | Safari | | | |
| Document upload — Android Chrome | | | Chrome | | | |
| E-signature on touchscreen | | | | | | |
| Arabic RTL layout | | | | | | |
| Payment flow | | | | | | |
| Staff camera upload | | | | | | |
