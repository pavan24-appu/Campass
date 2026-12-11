import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { CONTACT_EMAIL } from '../utils';
import { Accordion } from './Common';

export default function Footer() {
  const { user } = useApp();
  return <footer className="footer wrap"><div className="footer-glass">
    <div className="footer-cols">
      <section><Link to="/" className="logo" style={{ marginBottom: 12 }}><img src="/logo.png" alt="" />Campass</Link>
        <p>One place for campus workshops, team competitions and hackathons. Register, pay and walk in with your QR pass.</p></section>
      <section className="footer-more"><Accordion title="How it works"><ol>
        <li>Create an account with your name, USN, email and mobile number.</li>
        <li>Choose an event and register. For paid events, pay by UPI and enter the 12-digit UTR.</li>
        <li>Once confirmed, show your QR pass at the gate. It works once at each checkpoint.</li></ol></Accordion>
      <Accordion title="Payments and privacy"><ul>
        <li>Fees go to the event’s UPI ID. A person checks each payment before the pass is issued, so approval can take a while.</li>
        <li>Event staff can see your name, USN and contact details to run events.</li></ul></Accordion></section>
      {(user || CONTACT_EMAIL) && <nav aria-label="Footer"><h2>{user ? 'Quick links' : 'Help'}</h2><ul>
        {user && <><li><Link to="/">All events</Link></li><li><Link to="/passes">My passes</Link></li><li><Link to="/announcements">Announcements</Link></li><li><Link to="/account/passport">My account</Link></li></>}
        {CONTACT_EMAIL && <li><a href={`mailto:${CONTACT_EMAIL}?subject=Campass%20help`}>Email the help desk</a></li>}</ul></nav>}
    </div>
    <div className="footer-base"><p>© {new Date().getFullYear()} Campass</p><p><a href="#root" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0 }); }}>Back to top</a></p></div>
  </div></footer>;
}
