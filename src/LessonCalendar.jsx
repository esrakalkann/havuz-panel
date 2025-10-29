import React, { useState, useEffect } from "react";
import { Calendar, dateFnsLocalizer } from "react-big-calendar";
import { format, parse, startOfWeek, getDay, addDays } from "date-fns";
import tr from "date-fns/locale/tr";
import "react-big-calendar/lib/css/react-big-calendar.css";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import Select from "react-select";
import { db } from "./firebase";
import {
  arrayUnion,
  deleteDoc,
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  getDocs,
  getDoc,              // ✅ Firestore'dan tek belge okumak için
  Timestamp,
} from "firebase/firestore";

// 🔧 Yardımcılar
function normalizeDate(dateField) {
  if (!dateField) return null;
  if (dateField.toDate) return dateField.toDate();
  if (dateField.seconds) return new Date(dateField.seconds * 1000);
  if (typeof dateField === "string") return new Date(dateField);
  if (dateField instanceof Date) return dateField;
  return null;
}
const dateKeyOf = (dt) => (dt instanceof Date ? dt.toISOString().split("T")[0] : "");

const locales = { tr };
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
});

export default function LessonsCalendar() {
  const [events, setEvents] = useState([]);
  const [members, setMembers] = useState([]);
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [selectedAttendees, setSelectedAttendees] = useState([]);
  const [lessonType, setLessonType] = useState("çocuk");
  const [date, setDate] = useState(new Date());
  const [currentDate, setCurrentDate] = useState(new Date());

  // 🔹 Dersleri çek
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "lessonsReccurring"), (snapshot) => {
      const baseLessons = snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();
          const start = normalizeDate(data.date);
          if (!start) return null;
          const end = new Date(start);
          end.setHours(end.getHours() + 1);

          return {
            id: docSnap.id,
            title: `${data.lessonType} dersi`,
            start,
            end,
            attendees: data.attendees || [], // (legacy) - artık attendanceByDate kullanılacak
            lessonType: data.lessonType,
            deletedOccurrences: data.deletedOccurrences || [],
            singleWeek: data.singleWeek || false,
            attendanceByDate: data.attendanceByDate || {}, // ✅ haftaya göre katılım
          };
        })
        .filter(Boolean);

      // Salı/Perşembe, Çarşamba/Cuma, Cumartesi/Pazar kopyaları
      const seeds = [];
      baseLessons.forEach((ev) => {
        if (ev.singleWeek) {
          // Tek seferlik dersi aynen seed'e koy
          seeds.push({ ...ev, id: `${ev.id}_single` });
          return;
        }

        const d = ev.start.getDay();
        seeds.push({ ...ev, id: `${ev.id}_base` });

        if (d === 2) {
          // Salı → Perşembe
          seeds.push({
            ...ev,
            id: `${ev.id}_thu`,
            start: addDays(ev.start, 2),
            end: addDays(ev.end, 2),
          });
        } else if (d === 3) {
          // Çarşamba → Cuma
          seeds.push({
            ...ev,
            id: `${ev.id}_fri`,
            start: addDays(ev.start, 2),
            end: addDays(ev.end, 2),
          });
        } else if (d === 6) {
          // Cumartesi → Pazar
          seeds.push({
            ...ev,
            id: `${ev.id}_sun`,
            start: addDays(ev.start, 1),
            end: addDays(ev.end, 1),
          });
        }
      });

      // Haftalara yay ve o haftanın attendance'ını doldur
      const repeated = [];
      seeds.forEach((seed) => {
        // Tek seferlik ders: sadece kendi tarihi
        if (seed.id.includes("_single")) {
          const k = dateKeyOf(seed.start);
          const weekAttendees =
            (seed.attendanceByDate && seed.attendanceByDate[k]) ||
            seed.attendees || [];
          repeated.push({ ...seed, attendees: weekAttendees });
          return;
        }

        // Tekrarlayan ders: 24 hafta
        for (let i = 0; i <= 24; i++) {
          const nextStart = addDays(seed.start, i * 7);
          const nextEnd = addDays(seed.end, i * 7);
          const k = dateKeyOf(nextStart);

          // iptal edilmiş occurrence'ı gösterme
          if (seed.deletedOccurrences.includes(k)) continue;

          // ✅ O haftanın katılımcıları
          const weekAttendees =
            (seed.attendanceByDate && seed.attendanceByDate[k]) || [];

          repeated.push({
            ...seed,
            id: `${seed.id}_w${i}`,
            start: nextStart,
            end: nextEnd,
            attendees: weekAttendees,
          });
        }
      });

      setEvents(repeated);
    });

    return () => unsub();
  }, []);

  // 🔹 Üyeleri çek
  useEffect(() => {
    async function fetchMembers() {
      const snap = await getDocs(collection(db, "kullanici"));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setMembers(list);
    }
    fetchMembers();
  }, []);

  // 🔹 Tek haftalık ders oluştur
  const handleAddLesson = async (e) => {
    e.preventDefault();

    try {
      await addDoc(collection(db, "lessonsReccurring"), {
        lessonType,
        date: Timestamp.fromDate(date),
        attendees: [],             // legacy alan (tutuyoruz)
        attendanceByDate: {},      // ✅ tarih-bazlı katılım
        deletedOccurrences: [],
        singleWeek: true,          // bu hep tek seferlik
      });

      alert("Bu haftalık ders başarıyla eklendi!");
    } catch (err) {
      console.error("Ders ekleme hatası:", err);
      alert("Ders eklenirken hata oluştu!");
    }
  };

  // 🔹 Ders seçimi — o haftanın katılımcısını oku
  const handleSelectEvent = async (event) => {
    try {
      const baseId = event.id.split("_")[0];
      const baseRef = doc(db, "lessonsReccurring", baseId);
      const baseSnap = await getDoc(baseRef);
      const data = baseSnap.exists() ? baseSnap.data() : {};

      const k = dateKeyOf(event.start);
      const weekAttendees =
        (data.attendanceByDate && data.attendanceByDate[k]) ||
        (event.singleWeek ? data.attendees || [] : []) || [];

      setSelectedLesson(event);
      setSelectedAttendees(weekAttendees);
    } catch (e) {
      console.error("Ders katılımcılarını okuma hatası:", e);
      setSelectedLesson(event);
      setSelectedAttendees(event.attendees || []);
    }
  };

  // 🔹 Katılım kaydet — sadece o haftayı güncelle
  const saveAttendance = async () => {
    if (!selectedLesson) return;
    try {
      const baseId = selectedLesson.id.split("_")[0];
      const lessonRef = doc(db, "lessonsReccurring", baseId);

      // Önce Firestore'dan mevcut haftanın listesi
      const snap = await getDoc(lessonRef);
      //const prev = snap.exists() ? (snap.data().attendees || []) : [];
      const data = snap.exists() ? snap.data() : {};
      const k = dateKeyOf(selectedLesson.start);

      const prev = (data.attendanceByDate && data.attendanceByDate[k]) ||
                   (selectedLesson.singleWeek ? (data.attendees || []) : []) ||
                   [];

      const current = selectedAttendees;

      const added = current.filter((id) => !prev.includes(id));
      const removed = prev.filter((id) => !current.includes(id));

      // ✅ Sadece o haftayı güncelle
      await updateDoc(lessonRef, {
        [`attendanceByDate.${k}`]: current,
      });

      for (const memberId of removed) {
      const member = members.find((m) => m.id === memberId);
      if (!member) continue;
      await updateDoc(doc(db, "kullanici", memberId), {
        attendedLessons: Math.max(0, (member.attendedLessons || 0) - 1),
        remainingLessons: Math.min(member.monthlyLessons, (member.remainingLessons || 0) + 1),
      });
    }


      // Kullanıcı sayaçlarını güncelle
      for (const memberId of added) {
        const member = members.find((m) => m.id === memberId);
        if (!member) continue;
        await updateDoc(doc(db, "kullanici", memberId), {
          attendedLessons: (member.attendedLessons || 0) + 1,
          remainingLessons: Math.max(
            0,
            (member.remainingLessons || member.monthlyLessons) - 1
          ),
        });
      }

      for (const memberId of removed) {
        const member = members.find((m) => m.id === memberId);
        if (!member) continue;
        await updateDoc(doc(db, "kullanici", memberId), {
          attendedLessons: Math.max(0, (member.attendedLessons || 0) - 1),
          remainingLessons:
            (member.remainingLessons || member.monthlyLessons) + 1,
        });
      }

      setSelectedLesson(null);
      setSelectedAttendees([]);
    } catch (err) {
      console.error("Katılım kaydı hatası:", err);
    }
  };

  // 🔹 Dersi sil — tek seferlikse belgeyi sil, tekrarlayan ise sadece bu haftayı iptal et
  const deleteLesson = async (lesson) => {
    try {
      const baseId = lesson.id.split("_")[0];
      const lessonRef = doc(db, "lessonsReccurring", baseId);
      const k = dateKeyOf(lesson.start);

      const snap = await getDoc(lessonRef);
      const data = snap.exists() ? snap.data() : {};

      if (data.singleWeek) {
        // tek seferlik ders tamamen silinir
        await deleteDoc(lessonRef);
      } else {
        // tekrarlayan ders: sadece bu tarih iptal
        await updateDoc(lessonRef, {
          deletedOccurrences: arrayUnion(k),
          // İstersen bu tarihin attendance'ını da temizleyebilirsin:
          [`attendanceByDate.${k}`]: [],
        });
      }

      alert("Ders silindi/iptal edildi.");
      setSelectedLesson(null);
    } catch (err) {
      console.error("Ders silme hatası:", err);
      alert("Ders silinirken bir hata oluştu!");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "85vh" }}>
      {/* Ders ekleme formu */}
      <div style={{ padding: 20 }}>
        <form
          onSubmit={handleAddLesson}
          style={{ marginBottom: 20, display: "flex", gap: 10 }}
        >
          <select value={lessonType} onChange={(e) => setLessonType(e.target.value)}>
            <option value="kadın">Kadın</option>
            <option value="erkek">Erkek</option>
            <option value="çocuk">Çocuk</option>
          </select>
          <DatePicker
            selected={date}
            onChange={(d) => setDate(d)}
            showTimeSelect
            timeFormat="HH:mm"
            timeIntervals={60}
            timeCaption="Saat"
            dateFormat="Pp"
          />
          <button type="submit">Ders Oluştur</button>
        </form>
      </div>

      {/* Takvim + sağ panel */}
      <div style={{ flex: 1, display: "flex" }}>
        <div style={{ flex: 3, padding: 20 }}>
          <Calendar
            localizer={localizer}
            events={events}
            view="week"
            views={["week", "month"]}
            date={currentDate}
            onNavigate={(newDate) => setCurrentDate(newDate)}
            startAccessor="start"
            endAccessor="end"
            style={{ height: "100%", fontSize: "16px" }}
            onSelectEvent={handleSelectEvent}
            min={new Date(2025, 0, 1, 9, 0)}
            max={new Date(2025, 0, 1, 23, 0)}
            culture="tr"
            eventPropGetter={(event) => {
              let backgroundColor = "gray";
              if (event.lessonType === "erkek") backgroundColor = "#4A90E2";
              if (event.lessonType === "kadın") backgroundColor = "#E91E63";
              if (event.lessonType === "çocuk") backgroundColor = "#4CAF50";
              return { style: { backgroundColor, color: "white", borderRadius: 6 } };
            }}
          />
        </div>

        {selectedLesson && (
          <div style={{ flex: 1.5, borderLeft: "1px solid #ddd", padding: 20 }}>
            <h3>{selectedLesson.title}</h3>
            <p>{selectedLesson.start.toLocaleString("tr-TR")}</p>
            <h4>Katılımcılar (sadece bu hafta)</h4>

            <Select
              isMulti
              options={members
                .filter((m) => m.type === selectedLesson.lessonType)
                .map((m) => ({ value: m.id, label: `${m.name} (${m.type})` }))}
              value={selectedAttendees
                .map((id) => {
                  const m = members.find((mem) => mem.id === id);
                  return m ? { value: m.id, label: `${m.name} (${m.type})` } : null;
                })
                .filter(Boolean)}
              onChange={(opts) => setSelectedAttendees(opts.map((o) => o.value))}
            />

            <div style={{ marginTop: 15 }}>
              <button onClick={() => deleteLesson(selectedLesson)}>Bu Dersi Sil</button>
              <button onClick={saveAttendance} style={{ marginLeft: 10 }}>
                Katılımı Kaydet
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}