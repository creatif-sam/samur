import React from 'react';
import { Shield, Lock, Users, Database, Trash2, Mail, Bell, Baby, RefreshCw, Globe, Link2, Hourglass } from 'lucide-react';
import Link from 'next/link';

const PrivacyPolicy = () => {
  const lastUpdated = "December 24, 2026";

  return (
    <div className="min-h-screen bg-white text-gray-800 font-sans">
      {/* Header */}
      <header className="bg-purple-700 py-16 px-6 text-center text-white">
        <h1 className="text-4xl md:text-5xl font-bold mb-4">Privacy Policy</h1>
        <p className="text-purple-100 text-lg">How we protect your journey on Mastery</p>
        <div className="mt-6 inline-block bg-purple-800 px-4 py-2 rounded-full text-sm">
          Last Updated: {lastUpdated}
        </div>
      </header>

      <main className="max-w-4xl mx-auto py-12 px-6 leading-relaxed">

        {/* Section 1: Introduction */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Shield className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">1. Introduction</h2>
          </div>
          <p>
            Welcome to <strong>Mastery</strong> ("we," "us," "our"), developed by <strong>Samuel Gyasi and Urbright</strong>.
            Mastery is a personal growth app covering planning, goals, journaling, meditation, prayer,
            Bible reading, and budgeting, available as a web app (mastery.samuelgyasi.com), an installable
            PWA, and a mobile app for Android (Google Play) and iPhone (App Store). This Privacy Policy explains what information we collect,
            how we use it, who we share it with, and the choices you have — including the deletion tools
            available in the app.
          </p>
          <p className="mt-4">
            By using Mastery, you agree to the collection and use of information as described here. If you
            do not agree, please do not use the app.
          </p>
        </section>

        {/* Section 2: Data Collection */}
        <section className="mb-12 bg-purple-50 p-8 rounded-2xl border border-purple-100">
          <div className="flex items-center mb-4">
            <Database className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">2. Data We Collect</h2>
          </div>
          <ul className="list-disc ml-6 space-y-3">
            <li><strong>Account information:</strong> Email address, name, and password (handled securely via Supabase Auth). We never see or store your plaintext password.</li>
            <li><strong>Profile content:</strong> Profile photo and any videos/images you choose to upload.</li>
            <li><strong>Personal content you create:</strong> Goals and vision boards (including images), roles, your mission and vision statements, weekly big rocks, daily planner entries and tasks, journal/notebook entries, meditation logs, prayer sessions, prayer requests (with any promise verse you attach) and a record of when they were prayed for, Bible reading progress, books and reading notes, and work logs.</li>
            <li><strong>Business card:</strong> The name, title, email, phone number, website, LinkedIn link and photo you put on your card. See section 5 for who can see it.</li>
            <li><strong>Booking page:</strong> Your booking settings (link, title, meeting lengths, hours, days and where you meet, such as a video-call link or an address).</li>
            <li><strong>People who book a time with you:</strong> When someone books through your booking page, we store the name, email address, optional phone number and note they enter, their time zone and language, and the time they booked. These visitors do not need a Mastery account.</li>
            <li><strong>App waitlist:</strong> If you join the waitlist for the mobile apps, the name and email address you enter, the language of the page and when you joined. See section 6.</li>
            <li><strong>Prayer times and time zone:</strong> The daily prayer reminder times you choose, and your device's time zone, saved to your account so reminders arrive at the right local time.</li>
            <li><strong>Financial data:</strong> Budget categories, transactions, and money-planner entries you manually enter. We do not connect to bank accounts or process payments — this data is for your personal tracking only.</li>
            <li><strong>Community content:</strong> Posts, comments, and goals you explicitly share with a partner or the community feed.</li>
            <li><strong>Notifications data:</strong> Push notification subscription details (a device/browser push token or Expo push token) and your notification preferences, used solely to deliver reminders to your device.</li>
            <li><strong>Technical data:</strong> Basic device and usage information (e.g. browser type, device type) needed for app stability and troubleshooting.</li>
          </ul>
        </section>

        {/* Section 3: Usage */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Lock className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">3. How We Use Your Data</h2>
          </div>
          <p className="mb-4">We use your information strictly to operate and improve Mastery:</p>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 border border-gray-100 rounded-lg shadow-sm">
              <span className="font-bold text-purple-700 block mb-1">App Functionality</span>
              Storing and syncing your goals, journal, planner, and other content across your devices.
            </div>
            <div className="p-4 border border-gray-100 rounded-lg shadow-sm">
              <span className="font-bold text-purple-700 block mb-1">Reminders & Notifications</span>
              Sending scheduled reminders (task, planner, reading, prayer times, goal-deadline, money) and partner updates that you can turn on or off.
            </div>
            <div className="p-4 border border-gray-100 rounded-lg shadow-sm">
              <span className="font-bold text-purple-700 block mb-1">Partnership Features</span>
              Enabling shared goals, accountability, and community posts you choose to share.
            </div>
            <div className="p-4 border border-gray-100 rounded-lg shadow-sm">
              <span className="font-bold text-purple-700 block mb-1">Emails</span>
              Sending your Sunday emails (the weekly summary, and the time and money email showing where your time and money went that week, built from your planner, roles, work hours, prayer time, money entries and budgets), booking confirmations and cancellations to you and to the people who book you, and the waitlist emails to people who join the app waitlist. You can turn off either Sunday email in your notification settings on the web.
            </div>
            <div className="p-4 border border-gray-100 rounded-lg shadow-sm">
              <span className="font-bold text-purple-700 block mb-1">Pages You Publish</span>
              Showing your business card and booking page to the people you give the link to.
            </div>
            <div className="p-4 border border-gray-100 rounded-lg shadow-sm">
              <span className="font-bold text-purple-700 block mb-1">Security & Support</span>
              Authenticating your account, preventing abuse, and responding to support requests.
            </div>
          </div>
          <p className="mt-4">
            Some features work only on your device and send nothing to us: <em>Ask Mastery</em> searches
            your own content inside the app, and the <em>Share my availability</em> message is put together
            on your device and only goes where you choose to send it.
          </p>
        </section>

        {/* Section 4: Notifications */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Bell className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">4. Push Notifications</h2>
          </div>
          <p>
            If you enable notifications, we store a push subscription token (web push endpoint/keys, or an
            Expo push token for the mobile app) tied to your account so we can deliver reminders.
            Web notifications are sent via the Web Push standard; the mobile app uses Expo's push
            notification service to deliver messages to your device. You can disable any notification type
            at any time in the app's notification settings, which stops future messages of that type.
          </p>
        </section>

        {/* Section 5: Public pages */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Link2 className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">5. Pages You Choose to Publish</h2>
          </div>
          <p className="mb-3">
            Two features create a page that people can open without a Mastery account. Both are off until
            you turn them on, and their pages ask search engines not to list them.
          </p>
          <ul className="list-disc ml-6 space-y-2">
            <li>
              <strong>Business card:</strong> Anyone with your card's link or QR code can see the details you put
              on it (name, title, email, phone, website, LinkedIn and photo) and save them as a contact. When the
              link is shared in a messaging app, a preview picture with your photo, name and title is shown.
              <em> Stop sharing</em> removes the card, and its link stops working.
            </li>
            <li>
              <strong>Booking page:</strong> Anyone with your booking link can see your name, photo, the title
              and description you write, where you meet, and the free times worked out from your planner within
              the hours you offer. They never see what your events are. A video-call link is given only to people
              who book. Turning off <em>Take bookings</em> stops new bookings.
            </li>
            <li>
              <strong>If you book a time with someone:</strong> The person you book sees the details you enter.
              You get a confirmation email with a link to view or cancel your booking. To have your details
              removed, email{' '}
              <a href="mailto:tech@samuelgyasi.com" className="text-purple-700 hover:underline">tech@samuelgyasi.com</a>.
            </li>
          </ul>
        </section>

        {/* Section 6: App waitlist */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Hourglass className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">6. The App Waitlist</h2>
          </div>
          <p className="mb-3">
            Anyone can join the waitlist for the Mastery Android and iPhone apps on our waitlist page
            (mastery.samuelgyasi.com/waitlist). You do not need a Mastery account.
          </p>
          <ul className="list-disc ml-6 space-y-2">
            <li>
              <strong>What we keep:</strong> The name and email address you enter, the language the page was
              in (English or French), and when you joined. It is not linked to a Mastery account.
            </li>
            <li>
              <strong>What we use it for:</strong> One welcome email when you join, and an email when the apps
              launch. We do not use it for anything else or add you to any other mailing list. Joining again
              with the same address does not send another email.
            </li>
            <li>
              <strong>Who sees it:</strong> Only us. The list is stored with Supabase, and the emails are sent
              through Resend (see section 7).
            </li>
            <li>
              <strong>Leaving the list:</strong> Email{' '}
              <a href="mailto:tech@samuelgyasi.com" className="text-purple-700 hover:underline">tech@samuelgyasi.com</a>{' '}
              and we will remove you. Otherwise we keep your details until we no longer need the list after
              the apps launch.
            </li>
          </ul>
        </section>

        {/* Section 7: Sharing */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Users className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">7. Data Sharing & Third Parties</h2>
          </div>
          <p className="mb-3">
            We <strong>do not sell</strong> your personal data. We only share data in these limited situations:
          </p>
          <ul className="list-disc ml-6 space-y-2">
            <li><strong>Supabase</strong> — our database, authentication, and file storage provider. Your account and content data are stored on Supabase's infrastructure under their security practices.</li>
            <li><strong>Vercel</strong> — hosts and serves the Mastery web app and API.</li>
            <li><strong>Expo Push Service</strong> (with Google Firebase Cloud Messaging on Android and Apple Push Notification service on iPhone) — delivers push notifications to the mobile app; it receives only the push token and notification content, not your account credentials.</li>
            <li><strong>Resend</strong> — sends our emails (your weekly summary and time and money email, booking emails to you and to the people who book you, and waitlist emails); it receives the recipient's address and the email's content, which for the time and money email includes the titles and amounts of your money entries.</li>
            <li><strong>Bible text services</strong> (getBible and bible-api.com) — supply Bible chapters when you read; they receive which chapter is requested, not your account details.</li>
            <li><strong>Speech recognition (mobile app)</strong> — when you tap the microphone to dictate, your speech is turned into text by your phone's speech service (Google on Android, Apple on iOS) under their privacy terms.</li>
            <li><strong>AI apps you connect</strong> (such as Claude or ChatGPT) — only if you connect one yourself. It receives your email address, your time zone, your currency, the planner events it looks up (titles, times, tasks, roles, reminders, and the names of people who booked you) and the money it looks up (entries, categories, budgets and debts). It can add, change and delete events, tasks, money entries, categories and debts, and set budgets. Our rules keep connected apps to your planner, roles, weekly rocks and money: they cannot open your journal, prayers, notebooks or settings. What the app receives is then handled under its own privacy policy. You can remove it at any time on the web, under <em>Connected apps</em> in your profile.</li>
            <li><strong>Your accountability partner</strong> — sees only what you share with them: shared goals and posts, prayer requests you mark shared (and when you prayed for theirs), books you share and their reading notes, the events you share in your week, and your check-ins and prayer streaks.</li>
            <li><strong>Pages you publish</strong> — your business card and booking page, as described in section 5.</li>
          </ul>
          <p className="mt-3">
            We may also disclose information if required by law, to protect our legal rights, or to
            investigate fraud or security issues.
          </p>
        </section>

        {/* Section 8: Data Retention & Deletion */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Trash2 className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">8. Data Retention & Deletion</h2>
          </div>
          <p className="mb-3">
            We keep your data for as long as your account is active, so the app can function. You are in
            full control of your data:
          </p>
          <ul className="list-disc ml-6 space-y-2">
            <li>
              <strong>Delete specific data:</strong> Use the <em>Delete Data</em> option in your profile settings
              (available at <code>/protected/delete-data</code> in the app) to remove individual categories of content.
            </li>
            <li>
              <strong>Deleted notes:</strong> Notes, sections and notebooks you delete stay in the Trash for
              30 days so you can bring them back, then they are removed. You can empty the Trash at any time.
            </li>
            <li>
              <strong>Delete your account:</strong> Use the <em>Delete Account</em> option in your profile settings
              (available at <code>/protected/delete-account</code> in the app) to permanently delete your account
              and all associated personal data. This action is irreversible.
            </li>
            <li>
              You can also request deletion by emailing us at{' '}
              <a href="mailto:tech@samuelgyasi.com" className="text-purple-700 hover:underline">tech@samuelgyasi.com</a>,
              even without opening the app.
            </li>
          </ul>
          <p className="mt-3">
            Bookings are kept so that both you and the person who booked can see and cancel them. Your
            business card is deleted as soon as you choose <em>Stop sharing</em>.
          </p>
          <p className="mt-3">
            Once a deletion request is processed, your personal data is removed from our active database,
            except where we are legally required to retain limited records.
          </p>
        </section>

        {/* Section 9: Security */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Lock className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">9. Data Security</h2>
          </div>
          <p>
            Data is transmitted using HTTPS/TLS encryption and stored with Supabase, which enforces
            row-level security so your data is only accessible to your authenticated account. No method of
            transmission or storage is 100% secure, but we work to protect your information using
            industry-standard practices.
          </p>
        </section>

        {/* Section 10: International Transfers */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Globe className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">10. International Data Transfers</h2>
          </div>
          <p>
            Our service providers (Supabase, Vercel, Resend, Expo) may process and store data in countries other
            than your own. By using Mastery, you consent to your data being transferred and processed
            outside your country of residence, with appropriate safeguards maintained by our providers.
          </p>
        </section>

        {/* Section 11: Children's Privacy */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Baby className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">11. Children's Privacy</h2>
          </div>
          <p>
            Mastery is not directed at children under 13, and we do not knowingly collect personal
            information from children under 13. If you believe a child has provided us with personal data,
            contact us at <a href="mailto:tech@samuelgyasi.com" className="text-purple-700 hover:underline">tech@samuelgyasi.com</a> and we will delete it.
          </p>
        </section>

        {/* Section 12: Your Rights */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <Shield className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">12. Your Rights</h2>
          </div>
          <p>
            Depending on your location, you may have rights to access, correct, export, or delete your
            personal data, and to object to or restrict certain processing. You can exercise most of these
            rights directly in the app (profile, delete-data, delete-account), or by contacting us at{' '}
            <a href="mailto:tech@samuelgyasi.com" className="text-purple-700 hover:underline">tech@samuelgyasi.com</a>.
          </p>
        </section>

        {/* Section 13: Changes */}
        <section className="mb-12">
          <div className="flex items-center mb-4">
            <RefreshCw className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">13. Changes to This Policy</h2>
          </div>
          <p>
            We may update this Privacy Policy from time to time. Material changes will be reflected by
            updating the "Last Updated" date above. Continued use of Mastery after changes take effect
            constitutes acceptance of the revised policy.
          </p>
        </section>

        {/* Section 14: Contact */}
        <section className="mt-16 pt-8 border-t border-gray-200 text-center">
          <div className="flex justify-center items-center mb-4">
            <Mail className="text-purple-700 mr-3" size={28} />
            <h2 className="text-2xl font-semibold text-purple-900">Contact Us</h2>
          </div>
          <p className="mb-2 font-medium">Samuel Gyasi & Urbright</p>
          <a href="mailto:tech@samuelgyasi.com" className="text-purple-700 hover:underline font-bold">
            tech@samuelgyasi.com
          </a>
          <p className="text-sm text-gray-500 mt-4 italic">Rabat, Morocco</p>
        </section>

        {/* Back to Home */}
        <div className="mt-12 text-center">
          <Link
            href="/"
            className="inline-block px-8 py-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-full transition-colors"
          >
            Back to Home
          </Link>
        </div>

      </main>

      {/* Footer */}
      <footer className="bg-gray-50 py-8 text-center text-gray-400 text-sm border-t border-gray-100">
        <div className="flex justify-center gap-6 mb-4">
          <Link href="/privacy" className="hover:text-purple-600 transition-colors">
            Privacy Policy
          </Link>
          <span>•</span>
          <Link href="/terms" className="hover:text-purple-600 transition-colors">
            Terms & Conditions
          </Link>
        </div>
        <p>&copy; {new Date().getFullYear()} Mastery. All rights reserved.</p>
      </footer>
    </div>
  );
};

export default PrivacyPolicy;
