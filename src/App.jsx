import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "./firebase";
import Login from "./Login";
import Dashboard from "./Dashboard";

export default function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => setUser(u));
  }, []);

  if (!user) {
    return <Login onLogin={() => {}} />;
  }

  return (
    <div>
      <button onClick={() => signOut(auth)}>Çıkış Yap</button>
      <Dashboard />
    </div>
  );
}