export default function Splash() {
  return (
    <div className="splash">
      <div className="splash-inner">
        <img src="/logo.svg" alt="Moneypline logo" className="splash-logo" />
        <h1 className="splash-name">Moneypline</h1>
        <p className="splash-tagline">
          Plan your day. Build your discipline.
          <br />
          Manage your money.
        </p>
        <div className="splash-loader">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
