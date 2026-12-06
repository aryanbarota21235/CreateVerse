/*
 * Shown, through middleware, to anyone who opens an admin address without being signed in. It is empty
 * on purpose: the admin layout draws the sign-in form around it, and nothing else is sent.
 */
export default function SignIn() {
  return null;
}
