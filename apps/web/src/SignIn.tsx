import { useState } from "react";
import { ArrowRight, Search, Wrench } from "lucide-react";
import { api, type Session } from "./api";
import { useAction } from "./ui";

export function SignIn({
  setup,
  worker,
  done
}: {
  setup: boolean;
  worker: boolean;
  done: (session: Session) => void;
}) {
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState("");
  const [consoleMode, setConsoleMode] = useState(false);
  const [role, setRole] = useState(worker ? "worker" : "consumer");
  const { busy, run, error } = useAction();

  async function requestCode() {
    const result = await api<{ phone: string; deliveryMode: string }>("/auth/send-otp", "POST", {
      phone
    });
    setConsoleMode(result.deliveryMode === "console");
    setSent(result.phone);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void run(async () => {
          if (setup)
            done(await api<Session>("/auth/profile", "POST", { name: data.get("name"), role }));
          else if (sent)
            done(await api<Session>("/auth/verify-otp", "POST", { phone, code: data.get("code") }));
          else await requestCode();
        });
      }}
    >
      {setup ? (
        <>
          <h2 id="dialog-title">Set up your profile</h2>
          <p className="modal-description">Choose one role for this phone number.</p>
          <label className="form-label">
            Your name
            <input
              className="text-input"
              required
              name="name"
              autoComplete="name"
              minLength={2}
              maxLength={100}
            />
          </label>
          <div className="role-choice-grid">
            {["consumer", "worker"].map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={role === value}
                className={"role-choice " + (role === value ? "active" : "")}
                onClick={() => setRole(value)}
              >
                {value === "worker" ? <Wrench size={18} /> : <Search size={18} />}
                <strong>{value === "worker" ? "Offer a service" : "Find a worker"}</strong>
              </button>
            ))}
          </div>
        </>
      ) : sent ? (
        <>
          <h2 id="dialog-title">Enter your code</h2>
          <p className="modal-description">
            {consoleMode
              ? "Local development — look in the API terminal for the six-digit code for "
              : "We sent a six-digit code to "}
            {sent}. It expires in ten minutes.
          </p>
          <label className="form-label">
            One-time code
            <input
              className="otp-input"
              key="code"
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
            />
          </label>
          <div className="actions">
            <button type="button" className="text-button" onClick={() => setSent("")}>
              Change number
            </button>
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => void run(requestCode)}
            >
              Resend code
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 id="dialog-title">Sign in or join</h2>
          <p className="modal-description">Use your mobile number to get a one-time code.</p>
          <label className="form-label" htmlFor="phone">
            Mobile number
          </label>
          <div className="phone-input-wrap">
            <span>+91</span>
            <input
              id="phone"
              key="phone"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              maxLength={24}
              placeholder="10-digit number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </>
      )}
      {error}
      <button className="button button-primary modal-submit" disabled={busy}>
        {busy
          ? "Please wait…"
          : setup
            ? "Save profile"
            : sent
              ? "Verify and continue"
              : "Send one-time code"}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
