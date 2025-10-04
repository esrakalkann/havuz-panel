import { useEffect, useState } from "react";
import { db } from "./firebase";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import LessonsCalendar from "./LessonCalendar";
import { differenceInMonths, startOfMonth, endOfMonth } from "date-fns";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  deleteDoc,
  onSnapshot,
} from "firebase/firestore";
//import logo from /Users/esrakalkan/Downloads/adasulogo.png
//import { deleteDoc } from "firebase/firestore";



const styles = {
  container: { 
    fontFamily: "Inter, Roboto, Arial", 
    padding: 20, 
    maxWidth: "%100", 
    margin: "0 auto",
    background: "linear-gradient(to bottom right, #E6F7FF, #FFFFFF)" // arka plan su dalgası gibi
  },
  header: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    marginBottom: 16,
    backgroundColor: "#E0F7FA", 
    //color: "white", 
    padding: "12px 20px", 
    borderRadius: 8 ,
    minHeight:80
  },
  logo: {
    height: 80, 
    width:"auto",  // logoyu büyütmek için
    marginRight: 15,
  },
  title: {
    fontSize: 45,         // yazı boyutu büyütüldü
    fontWeight: "bold",
    color: "#0D47A1",
    margin:0      // koyu mavi
  },
  filters: { display: "flex", gap: 10, alignItems: "center" },
  main: { display: "flex", gap: 20 },
  left: { 
    flex: 1, 
    maxHeight: "500px", 
    overflowY: "auto", 
    border: "1px solid #b3e5fc", 
    borderRadius: 10,
    background: "#ffffff",
    boxShadow: "0 4px 10px rgba(0,0,0,0.05)" 
  },
  right: { 
    width: 300, 
    padding: 16, 
    border: "1px solid #b3e5fc", 
    borderRadius: 10, 
    background: "#F0FFFF", 
    boxShadow: "0 4px 8px rgba(0,0,0,0.05)" 
  },
  list: { listStyle: "none", padding: 0, margin: 0 },
  card: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    padding: 14, 
    borderBottom: "1px solid #f0f0f0", 
    cursor: "pointer",
    transition: "background 0.2s",
  },
  badge: { 
    fontSize: 16, 
    marginLeft: 8, 
    padding: "2px 8px", 
    borderRadius: 12, 
    background: "#00BFFF", 
    color: "white" 
  },
  meta: { fontSize: 24, color: "#555", marginTop: 6 },
  form: { display: "flex", flexDirection: "column", gap: 10 },
  label: { fontSize: 26, display: "flex", flexDirection: "column", gap: 6, color: "#333" },
  input: { padding: "8px 10px", borderRadius: 6, border: "1px solid #87CEFA" },
  primaryBtn: { 
    padding: "10px 14px", 
    borderRadius: 6, 
    background: "#00BFFF", 
    color: "white", 
    border: "none", 
    cursor: "pointer", 
    fontWeight: "bold",
    transition: "background 0.2s",
  },
  empty: { padding: 14, color: "#777" }
};

const btn = (active) => ({
  padding: "6px 10px",
  borderRadius: 6,
  border: "1px solid #ddd",
  background: active ? "#2b6cb0" : "#fff",
  color: active ? "#fff" : "#222",
  cursor: "pointer",
});
function normalizeDate(dateField) {
    if (!dateField) return null;
    if (dateField.toDate) return dateField.toDate(); // Firestore Timestamp
    if (dateField.seconds) return new Date(dateField.seconds * 1000); // Firestore raw object
    if (typeof dateField === "string") return new Date(dateField); // ISO string
    if (dateField instanceof Date) return dateField; // zaten Date
    return null;
  }
export default function Dashboard() {
  const [kullanici, setKullanici] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: "",
    type: "çocuk",
    phone: "",
    monthlyLessons: 12,
    membershipType: "aylık", // yeni alan
  });
  const [lessons, setLessons] = useState([]);

  const [selectedMember, setSelectedMember] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchKullanici();
    resetLessons();

    // 🔹 Dersleri anlık dinle
    const q = collection(db, "lessons");
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setLessons(list);
    });
    return () => unsubscribe();
  }, []);

  async function fetchKullanici() {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "kullanici"));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setKullanici(list);
    } catch (err) {
      console.error("Fetch members error:", err);
      alert("Üyeler yüklenirken hata oluştu. Konsolu kontrol et.");
    }
    setLoading(false);
  }

  // 🔹 Üyelik reset mantığı
  async function resetLessons() {
    const snap = await getDocs(collection(db, "kullanici"));
    const users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    for (const user of users) {
      if (!user.membershipType || !user.membershipStart) continue;

      const start = user.membershipStart.toDate
        ? user.membershipStart.toDate()
        : new Date(user.membershipStart);

      const monthsPassed = differenceInMonths(new Date(), start);

      let shouldReset = false;
      let newLessons = user.monthlyLessons;

      if (user.membershipType === "aylık" && monthsPassed >= 1) {
        shouldReset = true;
        newLessons = 12;
      } else if (user.membershipType === "3 aylık" && monthsPassed >= 1) {
        shouldReset = true;
        newLessons = monthsPassed === 0 ? 8 : 12;
      } else if (user.membershipType === "yıllık" && monthsPassed >= 1) {
        shouldReset = true;
        newLessons = monthsPassed === 0 ? 8 : 12;
      }

      if (shouldReset) {
        await updateDoc(doc(db, "kullanici", user.id), {
          attendedLessons: 0,
          remainingLessons: newLessons,
          monthlyLessons: newLessons,
          membershipStart: new Date(),
        });
      }
    }
  }

  const openModal = (member) => {
    setSelectedMember(member);
    setIsModalOpen(true);
  };
  const closeModal = () => {
    setSelectedMember(null);
    setIsModalOpen(false);
  };

  const deleteMember = async (id) => {
    try {
      await deleteDoc(doc(db, "kullanici", id));
      setKullanici((prev) => prev.filter((m) => m.id !== id));
      closeModal();
    } catch (err) {
      console.error("Üye silme hatası:", err);
    }
  };

  const addLesson = async (lesson) => {
    try {
      await addDoc(collection(db, "lessons"), {
        ...lesson,
        members: [],
      });
    } catch (err) {
      console.error("Ders ekleme hatası:", err);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert("İsim girin.");
      return;
    }

    let initialLessons = form.monthlyLessons
    ? Number(form.monthlyLessons)
    : null;

  // Eğer boş bırakılırsa otomatik ayarla
  if (!initialLessons) {
    if (form.membershipType === "aylık") {
      initialLessons = 8; // aylık = 8
    } else if (form.membershipType === "3 aylık" || form.membershipType === "yıllık") {
      initialLessons = 8; // ilk ay = 8
    } else {
      initialLessons = 8; // fallback
    }
  }


    const payload = {
      name: form.name.trim(),
      type: form.type,
      phone: form.phone.trim(),
      membershipType: form.membershipType,
      monthlyLessons: initialLessons,
      attendedLessons: 0,
      remainingLessons: initialLessons,
      membershipStart: new Date(),
    };

    try {
      const ref = await addDoc(collection(db, "kullanici"), payload);
      setKullanici((prev) => [...prev, { id: ref.id, ...payload }]);
      setForm({ name: "", type: "çocuk", phone: "", monthlyLessons: 12, membershipType: "monthly" });
    } catch (err) {
      console.error("Add member error:", err);
      alert("Üye eklenirken hata oldu.");
    }
  };

  // 🔹 Filtre
  const filtered = kullanici.filter((m) => {
    if (filter === "all") return true;
    if (filter === "biten")
      return (m.remainingLessons ?? (m.monthlyLessons - m.attendedLessons)) <= 0;
    return m.type === filter;
  });

  return (
    <div style={styles.container}>
      <header style={styles.header}>
      <header style={styles.header}>
  <div style={{ display: "flex",justifyContent: "center", // yatayda ortalar
  alignItems: "center" }}>
    <img src="https://adasuyuzme.com/panel/uploads/settings_v/1280x720/adasulogo.png" alt="Logo" style={styles.logo} />
    <h1 style={styles.title}>Adasu Yüzme Havuzu Takip Paneli</h1>
  </div>
  <div>
    {/* filtre butonları burda */}
  </div>
</header>
<header>
</header>
        <div style={styles.filters}>
          <button style={btn(filter === "all")} onClick={() => setFilter("all")}>Tümü</button>
          <button style={btn(filter === "çocuk")} onClick={() => setFilter("çocuk")}>Çocuk</button>
          <button style={btn(filter === "kadın")} onClick={() => setFilter("kadın")}>Kadın</button>
          <button style={btn(filter === "erkek")} onClick={() => setFilter("erkek")}>Erkek</button>
          <button style={btn(filter==="biten")} onClick={() => setFilter("biten")}>Ders Hakkı Biten Üyeler</button>
          <button style={{ marginLeft: 12 }} onClick={fetchKullanici}>Yenile</button>
        </div>
      </header>

      <main style={styles.main}>
        {/* Üyeler */}
        <section style={styles.left}>
          <h2>Üyeler {loading ? " (yükleniyor...)" : ""}</h2>
          <ul style={styles.list}>
            {filtered.length === 0 && !loading && (
              <li style={styles.empty}>Gösterilecek üye yok.</li>
            )}
            {filtered.map((m) => {
              const remaining = m.remainingLessons ?? (m.monthlyLessons - m.attendedLessons);
              return (
                <li
                  key={m.id}
                  style={{
                    ...styles.card,
                    backgroundColor: remaining <= 0 ? "#ffe5e5" : "white",
                    color: remaining <= 0 ? "red" : "inherit",
                  }}
                  onClick={() => openModal(m)}
                >
                  <div>
                    <strong>{m.name}</strong>
                    <span style={styles.badge}>{m.type}</span>
                    <div style={styles.meta}>
                      Telefon: {m.phone || "—"} <br />
                      Üyelik: {m.membershipType} <br />
                      Aylık: {m.monthlyLessons ?? 0} • Gelinen: {m.attendedLessons ?? 0} •
                      Kalan: {remaining}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Yeni üye ekle */}
        <aside style={styles.right}>
          <h3>Yeni Üye Ekle</h3>
          <form onSubmit={handleAddMember} style={styles.form}>
            <label style={styles.label}>
              İsim
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={styles.input}
                placeholder="Ad Soyad"
              />
            </label>
            <label style={styles.label}>
              Telefon Numarası
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                style={styles.input}
                placeholder="Telefon Numarası"
              />
            </label>
            <label style={styles.label}>
              Grup
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                style={styles.input}
              >
                <option value="çocuk">Çocuk</option>
                <option value="kadın">Kadın</option>
                <option value="erkek">Erkek</option>
              </select>
            </label>
            <label style={styles.label}>
      Ders Sayısı (opsiyonel)
      <input
        type="number"
        value={form.monthlyLessons}
        onChange={(e) => setForm({ ...form, monthlyLessons: e.target.value })}
        style={styles.input}
        min={0}
        placeholder="Boş bırakırsanız otomatik atanır"
      />
    </label>

            <label style={styles.label}>
              Üyelik Tipi
              <select
                value={form.membershipType}
                onChange={(e) => setForm({ ...form, membershipType: e.target.value })}
                style={styles.input}
              >
                <option value="aylık">Aylık</option>
                <option value="3 aylık">3 Aylık</option>
                <option value="yıllık">Yıllık</option>
              </select>
            </label>
            <button type="submit" style={styles.primaryBtn}>Ekle</button>
          </form>
        </aside>
      </main>s

      {/* Ders Takvimi */}
      <div style={{ marginTop: 30 }}>
        <h2>Ders Takvimi</h2>
        <LessonsCalendar />
      </div>

      

      {/* Üye modal */}
      {isModalOpen && selectedMember && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: "rgba(0,0,0,0.5)", display: "flex",
          justifyContent: "center", alignItems: "center"
        }}>
          <div style={{ background: "white", padding: 20, borderRadius: 10, minWidth: 300 }}>
            <h2>{selectedMember.name}</h2>
            <p>Tür: {selectedMember.type}</p>
            <p>Telefon: {selectedMember.phone || "—"}</p>
            <p>Üyelik: {selectedMember.membershipType}</p>
            <p>Aylık Ders: {selectedMember.monthlyLessons}</p>
            <p>Gelinen: {selectedMember.attendedLessons}</p>
            <p>Kalan: {selectedMember.remainingLessons}</p>

            <h3>Katıldığı Dersler</h3>
<div style={{
  maxHeight: "200px",
  overflowY: "auto",
  border: "1px solid #eee",
  borderRadius: 6,
  padding: "8px",
  background: "#fafafa"
}}>
  {lessons
    .filter((lesson) => lesson.attendees?.includes(selectedMember.id))
    .map((lesson) => {
      const date = lesson.date?.seconds
        ? new Date(lesson.date.seconds * 1000)
        : new Date(lesson.date);
      return (
        <div key={lesson.id} style={{ marginBottom: 6 }}>
           - {date.toLocaleDateString("tr-TR")}  
           - {date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}  
           - {lesson.lessonType} dersi
        </div>
      );
    })}
</div>
            <div style={{ marginTop: 15 }}>
              <button onClick={() => deleteMember(selectedMember.id)}>Üyeyi Sil</button>
              <button onClick={closeModal} style={{ marginLeft: 10 }}>Kapat</button>
            </div>
          </div>
        </div>
      )}
    </div>

    
  );
}

function AddLesson({ onAddLesson }) {
  const [lessonType, setLessonType] = useState("kadın");
  const [date, setDate] = useState(new Date());

  const handleSubmit = (e) => {
    e.preventDefault();
    onAddLesson({ lessonType, date });
  };

  return (
    <form onSubmit={handleSubmit} style={{ marginBottom: 20 }}>
      <label>Ders Türü: </label>
      <select value={lessonType} onChange={(e) => setLessonType(e.target.value)}>
        <option value="kadın">Kadın Dersi</option>
        <option value="erkek">Erkek Dersi</option>
        <option value="çocuk">Çocuk Dersi</option>
      </select>
      <label style={{ marginLeft: 10 }}>Tarih: </label>
      <DatePicker selected={date} onChange={(d) => setDate(d)} />
      <button type="submit" style={{ marginLeft: 10 }}>Ders Oluştur</button>
    </form>
  );
}

