import { useEffect, useState } from "react";
import { db } from "./firebase";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import LessonsCalendar from "./LessonCalendar";
import { differenceInMonths } from "date-fns";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  deleteDoc,
  onSnapshot,
} from "firebase/firestore";

const styles = {
  container: { 
    fontFamily: "Inter, Roboto, Arial",
    padding: "20px 40px", // yanlardan biraz nefes alan ama tam genişlik
    width: "100vw",        // ekranın tamamını kapla
    minHeight: "100vh",    // dikeyde tam ekran
    margin: 0,
    background: "linear-gradient(to bottom right, #E6F7FF, #FFFFFF)",
    boxSizing: "border-box",
  },
  header: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    marginBottom: 16,
    backgroundColor: "#E0F7FA", 
    padding: "12px 20px", 
    borderRadius: 8,
    minHeight: 80
  },
  logo: {
    height: 80, 
    width:"auto", 
    marginRight: 15,
  },
  title: {
    fontSize: 45,
    fontWeight: "bold",
    color: "#0D47A1",
    margin: 0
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
  if (dateField.toDate) return dateField.toDate();
  if (dateField.seconds) return new Date(dateField.seconds * 1000);
  if (typeof dateField === "string") return new Date(dateField);
  if (dateField instanceof Date) return dateField;
  return null;
}

export default function Dashboard() {
  const [kullanici, setKullanici] = useState([]);
  const [filter, setFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState(""); // 🔍 yeni
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: "",
    type: "çocuk",
    phone: "",
    monthlyLessons: 8,
    membershipType: "aylık",
    registrationDate: new Date(), // 🗓️ yeni alan
  });
  const [lessons, setLessons] = useState([]);
  const [selectedMember, setSelectedMember] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchKullanici();
    resetLessons();

    const q = collection(db, "lessonsReccurring");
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
      alert("Üyeler yüklenirken hata oluştu.");
    }
    setLoading(false);
  }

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
      } else if (["3 aylık", "yıllık"].includes(user.membershipType) && monthsPassed >= 1) {
        shouldReset = true;
        newLessons = 12;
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

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert("İsim girin.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      type: form.type,
      phone: form.phone.trim(),
      membershipType: form.membershipType,
      monthlyLessons: form.monthlyLessons,
      attendedLessons: 0,
      remainingLessons: form.monthlyLessons,
      membershipStart: new Date(),
      registrationDate: form.registrationDate || new Date(), // 🆕
    };

    try {
      const ref = await addDoc(collection(db, "kullanici"), payload);
      setKullanici((prev) => [...prev, { id: ref.id, ...payload }]);
      setForm({
        name: "",
        type: "çocuk",
        phone: "",
        monthlyLessons: 8,
        membershipType: "aylık",
        registrationDate: new Date(),
      });
    } catch (err) {
      console.error("Add member error:", err);
      alert("Üye eklenirken hata oldu.");
    }
  };
  const [searchQuery, setSearchQuery] = useState("");
  const q = typeof searchQuery === "string" ? searchQuery.toLowerCase().trim() : "";

const filtered = (kullanici || []).filter((m = {}) => {
  const matchesType =
    filter === "all"
      ? true
      : filter === "biten"
      ? ((m.monthlyLessons ?? 0) - (m.attendedLessons ?? 0)) <= 0
      : m.type === filter;

  const name  = String(m?.name ?? "").toLowerCase();
  const phone = String(m?.phone ?? "").toLowerCase();

  const matchesSearch = q === "" || name.includes(q) || phone.includes(q);

  return matchesType && matchesSearch;
});
  
  return (
    <div style={styles.container}>
      <header style={styles.header}>
  <div style={{ textAlign: "center" }}>
    {/* Logo + Başlık */}
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        marginBottom: 10,
      }}
    >
      <img
        src="https://adasuyuzme.com/panel/uploads/settings_v/1280x720/adasulogo.png"
        alt="Logo"
        style={styles.logo}
      />
      <h1 style={styles.title}>Adasu Yüzme Havuzu Takip Paneli</h1>
    </div>

    {/* Filtreler + Arama yan yana */}
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
      }}
    >
      <button style={btn(filter === "all")} onClick={() => setFilter("all")}>Tümü ({kullanici.length})</button>
      <button style={btn(filter === "çocuk")} onClick={() => setFilter("çocuk")}>Çocuk ({kullanici.filter(m => m.type === "çocuk").length})</button>
      <button style={btn(filter === "kadın")} onClick={() => setFilter("kadın")}>Kadın ({kullanici.filter(m => m.type === "kadın").length})</button>
      <button style={btn(filter === "erkek")} onClick={() => setFilter("erkek")}>Erkek ({kullanici.filter(m => m.type === "erkek").length})</button>
      <button style={btn(filter === "biten")} onClick={() => setFilter("biten")}>Ders Hakkı Biten Üyeler</button>

      {/* 🔍 Arama kutusu küçültülmüş */}
      <input
        type="text"
        placeholder="Üye ara..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        style={{
          width: "200px",
          padding: "6px 8px",
          borderRadius: 6,
          border: "1px solid #87CEFA",
          fontSize: 16,
        }}
      />

      <button style={{ marginLeft: 6 }} onClick={fetchKullanici}>Yenile</button>
    </div>
  </div>
</header>
     

      <main style={styles.main}>
        <section style={styles.left}>
          <h2>Üyeler {loading ? " (yükleniyor...)" : ""}</h2>
          <ul style={styles.list}>
            {filtered.length === 0 && !loading && (
              <li style={styles.empty}>Gösterilecek üye yok.</li>
            )}
            {filtered.map((m) => {
              const remaining = (m.monthlyLessons ?? 0) - (m.attendedLessons ?? 0);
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
                      Aylık: {m.monthlyLessons ?? 0} • Gelinen: {m.attendedLessons ?? 0} • Kalan: {remaining}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Üye ekleme formu */}
        <aside style={styles.right}>
          <h3>Yeni Üye Ekle</h3>
          <form onSubmit={handleAddMember} style={styles.form}>
            <label style={styles.label}>
              İsim
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={styles.input} placeholder="Ad Soyad" />
            </label>
            <label style={styles.label}>
              Telefon
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={styles.input} placeholder="Telefon" />
            </label>
            <label style={styles.label}>
              Grup
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} style={styles.input}>
                <option value="çocuk">Çocuk</option>
                <option value="kadın">Kadın</option>
                <option value="erkek">Erkek</option>
              </select>
            </label>
            <label style={styles.label}>
    Ders Sayısı (opsiyonel)
    <input
      type="number"
      min={0}
      value={form.monthlyLessons}
      onChange={(e) =>
        setForm({ ...form, monthlyLessons: Number(e.target.value) })
      }
      style={styles.input}
      placeholder="Boş bırakırsanız otomatik 8 atanır"
    />
  </label>
            <label style={styles.label}>
              Kayıt Tarihi (opsiyonel)
              <DatePicker selected={form.registrationDate} onChange={(d) => setForm({ ...form, registrationDate: d })} dateFormat="dd/MM/yyyy" />
            </label>
            <label style={styles.label}>
              Üyelik Tipi
              <select value={form.membershipType} onChange={(e) => setForm({ ...form, membershipType: e.target.value })} style={styles.input}>
                <option value="aylık">Aylık</option>
                <option value="3 aylık">3 Aylık</option>
                <option value="yıllık">Yıllık</option>
              </select>
            </label>
            <button type="submit" style={styles.primaryBtn}>Ekle</button>
          </form>
        </aside>
      </main>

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
            <p>Kayıt Tarihi: {selectedMember.registrationDate
              ? new Date(selectedMember.registrationDate.seconds
                ? selectedMember.registrationDate.seconds * 1000
                : selectedMember.registrationDate
              ).toLocaleDateString("tr-TR")
              : "—"}
            </p>
            <p>Aylık Ders: {selectedMember.monthlyLessons}</p>
            <p>Gelinen: {selectedMember.attendedLessons}</p>
            <p>Kalan: {selectedMember.remainingLessons}</p>
            <h3>Katıldığı Dersler</h3>
            <div
              style={{
                maxHeight: "200px",
                overflowY: "auto",
                border: "1px solid #eee",
                borderRadius: 6,
                padding: "8px",
                background: "#fafafa",
              }}
            >
              {(() => {
                const attendedLessons = [];

                lessons.forEach((lesson) => {
                  // Haftalık sistem (attendanceByDate)
                  if (lesson.attendanceByDate) {
                    Object.entries(lesson.attendanceByDate).forEach(([dateKey, list]) => {
                      if (Array.isArray(list) && list.includes(selectedMember.id)) {
                        attendedLessons.push({
                          id: `${lesson.id}_${dateKey}`,
                          date: dateKey,
                          type: lesson.lessonType,
                        });
                      }
                    });
                  }

                  // Eski sistem (tek seferlik dersler)
                  if (Array.isArray(lesson.attendees) && lesson.attendees.includes(selectedMember.id)) {
                    const d = normalizeDate(lesson.date);
                    attendedLessons.push({
                      id: `${lesson.id}_legacy`,
                      date: d ? d.toISOString().split("T")[0] : "",
                      type: lesson.lessonType,
                    });
                  }
                });

                if (attendedLessons.length === 0) {
                  return <p style={{ color: "#777" }}>Bu üye henüz hiçbir derse katılmamış.</p>;
                }

                // Tarihe göre sırala (en yeni üstte)
                attendedLessons.sort((a, b) => new Date(b.date) - new Date(a.date));

                return attendedLessons.map((item) => (
                  <div key={item.id} style={{ marginBottom: 6 }}>
                    - {new Date(item.date).toLocaleDateString("tr-TR")} – {item.type} dersi
                  </div>
                ));
              })()}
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