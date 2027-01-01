import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/Brand';
import { PRODUCT_NAME, SUPPORT_CONTACT } from '../config';
import { TRIAL_DAYS } from '../lib/plans';

const UPDATED = '1 January 2027';

function LegalLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="standalone">
      <div className="page-header" style={{ marginBottom: 28, alignItems: 'center' }}>
        <Link to="/" className="brand">
          <BrandMark />
          {PRODUCT_NAME}
        </Link>
        <Link to="/" className="back">
          <ChevronLeft size={24} strokeWidth={2.4} aria-hidden="true" />
          Back
        </Link>
      </div>
      <article className="prose">
        <p className="eyebrow">Last updated {UPDATED}</p>
        <h1>{title}</h1>
        {children}
        {SUPPORT_CONTACT && (
          <>
            <h2>Contact</h2>
            <p>{SUPPORT_CONTACT}</p>
          </>
        )}
      </article>
    </div>
  );
}

export function Privacy() {
  return (
    <LegalLayout title="Privacy notice">
      <p>
        {PRODUCT_NAME} helps shop owners keep track of customer items and their status. This notice explains what information the service stores, why, and
        the choices you have.
      </p>

      <h2>Information we store</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your name, and the email address (Google sign-in) or phone number (phone sign-in) you use to sign in. We never
          see or store passwords; phone codes are sent and checked by Google.
        </li>
        <li>
          <strong>How you use the app:</strong> time spent in the app, number of visits, entries created and WhatsApp messages opened, the last time you were
          active, and the type of device (for example Android or Windows). This helps us understand whether the app is useful and plan improvements.
        </li>
        <li>
          <strong>Your shop profile:</strong> shop name, shop phone number, city, shop type and, if you add one, your UPI ID.
        </li>
        <li>
          <strong>Customer records you enter:</strong> customer name and phone number, item details, the work requested, accessories received, estimated
          cost, what has been paid so far and how (cash or UPI) and when, expected date, internal notes, status and a history of status changes.
        </li>
      </ul>
      <p>We do not store payment-card details, and the app does not ask for them.</p>

      <h2>How it is used</h2>
      <ul>
        <li>Only to run the service for your shop: showing, searching and updating your records.</li>
        <li>We do not sell personal data, show advertising, or use third-party analytics or tracking. Usage numbers are counted by the app itself and stored with your account.</li>
        <li>Customer phone numbers are not placed in website addresses, analytics or application logs.</li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li>Your customer records are visible only when you are signed in to your own account. Access is enforced by server-side security rules.</li>
        <li>
          The platform host can see each account’s name, email or phone number, shop details, sign-up date, the usage numbers above, and whether the
          account is active, to operate and improve the service. The host cannot view your customers or their records.
        </li>
        <li>Data is stored with Google Cloud Firebase, which processes it on our behalf. The website itself is served by a hosting provider (Render) that does not store your records.</li>
      </ul>

      <h2>WhatsApp messages</h2>
      <p>
        “Send WhatsApp” opens WhatsApp on your device with a draft message. You decide whether to send it. {PRODUCT_NAME} does not send messages for you
        and cannot read your WhatsApp conversations.
      </p>

      <h2>Payments</h2>
      <p>
        {PRODUCT_NAME} does not handle money. It records what you tell it was paid. If you add a UPI ID, WhatsApp messages can include a link to a
        page that shows your shop name, the amount and your UPI ID, and opens the customer’s own UPI app to pay you directly. That page stores
        nothing and is not linked to your records.
      </p>

      <h2>Your {PRODUCT_NAME} subscription</h2>
      <p>
        When you pay for a plan by UPI, we store the plan, the amount, the UPI reference number (UTR) you type, when you sent it, and whether and
        when it was approved or rejected (with any reason). The host uses these to check your payment against the money received. We also keep a
        record that your Google account (or phone number) has used its free trial, and a log of changes the host makes to your access. We never see
        your UPI PIN or bank details; the payment itself happens in your own UPI app.
      </p>

      <h2>Status links</h2>
      <p>
        Each open entry has a status link that you can send to the customer. Anyone with that link can see, for that one item only: your shop
        name and phone number, the customer’s first name, the item, its status and promised date, the price, what has been paid and your UPI ID.
        It never shows the customer’s phone number, the problem description or your notes. Links are long and random, so they can’t be guessed.
        A link stops working 30 days after the item is delivered, when you delete the entry, or when you delete your account.
      </p>

      <h2>Nova, the in-app helper</h2>
      <p>
        Nova understands what you type on your device: it reads the entries already on your screen to show reminders, answer questions and make the
        changes you ask for (adding, editing or deleting entries, marking them Ready or Delivered, recording payments). Nothing you type to Nova is
        sent to us or anyone else. Your conversation with Nova is kept in your browser on this device, so Nova remembers it next time; “New chat”
        deletes it. Nova’s own settings (whether it is shown, where you placed it, which tips you’ve seen, whether you finished the tour, the
        language you picked and whether Nova’s voice is on) are also saved on this device only. You can turn Nova off in Settings.
      </p>
      <p>
        If you speak to Nova with the microphone, your phone’s or browser’s own speech service turns your voice into text (Google on most Android
        phones and in Chrome, Apple on iPhones). That company receives the audio while you speak; Rupya does not. Nova then works with the text on
        your device as above. Typing instead of speaking keeps everything on your device.
      </p>
      <p>
        Nova reads lines aloud (in the tour, and its replies when you spoke to it) using your device’s own speech voice. Most phone voices work on
        the device. Some browsers’ online voices (for example in Chrome or Edge on a computer) send the line being read, which may include names,
        to the browser maker (Google or Microsoft) to turn it into speech.
      </p>

      <h2>Your customers’ information</h2>
      <p>
        As a shop owner you decide which customer details to record. Collect only what you need, tell customers why you keep their number, and respect
        requests to correct or delete their details. You can edit or delete any entry at any time. Applicable data-protection law, including India’s
        Digital Personal Data Protection Act, 2023, may apply to you.
      </p>

      <h2>Keeping and deleting data</h2>
      <p>
        Records stay until you delete them, including while your plan is not active. You can delete individual entries, or delete your whole
        account from Settings, which removes your shop, all entries and their history, and your sign-in. Payment records, the free-trial record and
        the host’s access log are kept after an account is deleted, as proof of payment and so each account gets one free trial.
      </p>

      <p className="subtle" style={{ fontSize: 13 }}>
        This notice is a starting point and should be reviewed by a qualified professional before public launch.
      </p>
    </LegalLayout>
  );
}

export function Terms() {
  return (
    <LegalLayout title="Terms of use">
      <p>By using {PRODUCT_NAME} you agree to these terms.</p>
      <h2>The service</h2>
      <ul>
        <li>{PRODUCT_NAME} is a tool for recording customer items, tracking their status and preparing WhatsApp messages.</li>
        <li>The service is provided “as is”. We work to keep it available and your data safe, but we cannot guarantee uninterrupted access.</li>
        <li>Keep your own copy of anything you can’t afford to lose.</li>
      </ul>
      <h2>Your responsibilities</h2>
      <ul>
        <li>Keep your Google account secure; anyone with access to it can access your shop.</li>
        <li>Only record customer information you are allowed to collect, and use it only to serve those customers.</li>
        <li>Send WhatsApp messages only to customers who expect to hear from you. Bulk or unsolicited messaging is not permitted.</li>
        <li>Do not use the service for anything unlawful.</li>
      </ul>
      <h2>Plans and payment</h2>
      <ul>
        <li>New accounts get one {TRIAL_DAYS}-day free trial per Google account or phone number. After that, a paid plan is needed to use the app.</li>
        <li>Plans: Monthly ₹999 for 30 days, Quarterly ₹2,499 for 90 days, Lifetime ₹6,999 once. Prices may change for future purchases; a plan you’ve paid for keeps its price.</li>
        <li>You pay by UPI and send the UTR number. Access starts once we have checked and approved the payment. A payment we can’t match may be rejected with a reason.</li>
        <li>Time you pay for is added to any time you still have. Lifetime lasts for as long as the service runs.</li>
        <li>Plans don’t renew automatically and no payment details are saved. The price shown is the full amount, with no extra charges.</li>
        <li>When a plan ends, your records are kept and come back when you renew.</li>
        <li>For help with a payment or a refund request, contact us with your UTR number{SUPPORT_CONTACT ? ` at ${SUPPORT_CONTACT}` : ''}.</li>
      </ul>
      <h2>Accounts</h2>
      <ul>
        <li>We may suspend an account that breaks these terms or puts others at risk. Your records are kept while an account is suspended.</li>
        <li>You can delete your account at any time from Settings.</li>
      </ul>
      <h2>Changes</h2>
      <p>We may update these terms. Material changes will be shown in the app before they take effect.</p>
      <p className="subtle" style={{ fontSize: 13 }}>
        These terms are a starting point and should be reviewed by a qualified professional before public launch.
      </p>
    </LegalLayout>
  );
}
