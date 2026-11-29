import { useState } from 'react';
import { EyeIcon, EyeOffIcon } from './Icons';
// Password box with a show / hide button
export default function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return <div className="password">
    <input {...props} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
    <button type="button" className="icon" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} title={show ? 'Hide password' : 'Show password'}>{show ? <EyeOffIcon /> : <EyeIcon />}</button>
  </div>;
}
