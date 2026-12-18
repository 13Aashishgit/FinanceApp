import { rupeesToPaise } from "@/lib/money";

const sampleAmount = "1,250.50";

export default function HomePage() {
  const paise = rupeesToPaise(sampleAmount);

  return (
    <main>
      <h1>Personal Finance</h1>
      <p>The app is running on this machine.</p>
      <p>
        First function: <code>{sampleAmount}</code> is stored as{" "}
        <code>{paise}</code> paise.
      </p>
    </main>
  );
}
