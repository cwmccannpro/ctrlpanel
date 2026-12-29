import Brand from './Brand.jsx';
import GetStarted from './GetStarted.jsx';
import mark from '../../assets/brand/velvet-ox.svg';

const QUESTIONS = [
  ['Who is Velvet Ox for?', 'One person with a lot to carry: a business or two, a few channels and a life around them. Each account is private. There are no shared boards or team seats.'],
  ['What can I connect?', 'Gmail, Outlook, Instagram, Messenger and a Twilio number for the inbox. Google Calendar, iCloud and calendar links for your day. YouTube, Instagram and X for your numbers. Everything is optional.'],
  ['Does it send messages or post for me?', 'Not on its own. The inbox is for reading, and replies open in the app they came from. Texts and emails from workflows are switched off in this release. Studio tracks your videos but never posts one by itself.'],
  ['Can I use it on my phone?', 'Yes. Open it in your phone’s browser and sign in with the same account. You can add it to your home screen, too.'],
];

export default function Closing() {
  return (
    <>
      <section className="lp-section lp-width lp-faq" id="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Before you start</h2>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="faq">
              <summary>{question}<i className="ti ti-plus" aria-hidden="true" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="lp-close" aria-labelledby="close-title">
        <div className="lp-width">
          <div>
            <h2 id="close-title">Let the ox pull.</h2>
            <p>Create your account, choose what you want to keep track of and start with today.</p>
            <GetStarted />
          </div>
          <img src={mark} width="744" height="752" alt="" loading="lazy" />
        </div>
      </section>
      <footer className="lp-foot lp-width"><Brand /><a className="lp-quiet" href="#top">Back to top</a></footer>
    </>
  );
}
