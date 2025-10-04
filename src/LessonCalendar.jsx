import React, { useState, useEffect } from "react";
import { Calendar, dateFnsLocalizer } from "react-big-calendar";
import { format, parse, startOfWeek, getDay,addDays } from "date-fns";
import tr from "date-fns/locale/tr";
import "react-big-calendar/lib/css/react-big-calendar.css";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import Select from "react-select";

import { db } from "./firebase";
import {
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  getDocs,
  deleteDoc,
  Timestamp,
} from "firebase/firestore";

// 📌 Tarih normalize
function normalizeDate(dateField) {
  if (!dateField) return null;
  if (dateField.toDate) return dateField.toDate();
  if (dateField.seconds) return new Date(dateField.seconds * 1000);
  if (typeof dateField === "string") return new Date(dateField);
  if (dateField instanceof Date) return dateField;
  return null;
}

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

  const [showLessonList, setShowLessonList] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());
  
  // Dersleri çek
// Dersleri çek
useEffect(() => {
  const unsub = onSnapshot(collection(db, "lessonsReccurring"), (snapshot) => {
    // 1) Firestore’dan baz dersleri al
    const baseLessons = snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        const start = normalizeDate(data.date);
        if (!start) return null;
        const end = new Date(start);
        end.setHours(end.getHours() + 1);

        return {
          id: docSnap.id,                 // base id (silme/kaydetme için)
          title: `${data.lessonType} dersi`,
          start,
          end,
          attendees: data.attendees || [],
          lessonType: data.lessonType,
        };
      })
      .filter(Boolean);

    // 2) Aynı haftadaki “eş gün” kopyasını üret
    // JS getDay(): 0 Pazar, 1 Pazartesi, 2 Salı, 3 Çarşamba, 4 Perşembe, 5 Cuma, 6 Cumartesi
    const seeds = [];
    baseLessons.forEach((ev) => {
      const d = ev.start.getDay();
      // Baz dersi her zaman dahil et
      seeds.push({ ...ev, id: `${ev.id}_base` });

      if (d === 2) {
        // Salı → Perşembe (+2 gün)
        seeds.push({
          ...ev,
          id: `${ev.id}_thu_base`,
          start: addDays(ev.start, 2),
          end: addDays(ev.end, 2),
        });
      } else if (d === 3) {
        // Çarşamba → Cuma (+2 gün)
        seeds.push({
          ...ev,
          id: `${ev.id}_fri_base`,
          start: addDays(ev.start, 2),
          end: addDays(ev.end, 2),
        });
      } else if (d === 6) {
        // Cumartesi → Pazar (+1 gün)
        seeds.push({
          ...ev,
          id: `${ev.id}_sun_base`,
          start: addDays(ev.start, 1),
          end: addDays(ev.end, 1),
        });
      }
    });

    // 3) Her seed (baz + eş gün) için 12 hafta tekrar üret
    const repeated = [];
    seeds.forEach((seed) => {
      for (let i = 0; i <= 24; i++) {
        repeated.push({
          ...seed,
          id: `${seed.id}_w${i}`,           // örn: <docid>_thu_base_w4
          start: addDays(seed.start, i * 7),
          end: addDays(seed.end, i * 7),
        });
      }
    });

    setEvents(repeated);
  });

  return () => unsub();
}, []);
  
  // Üyeler
  useEffect(() => {
    async function fetchMembers() {
      const snap = await getDocs(collection(db, "kullanici"));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setMembers(list);
    }
    fetchMembers();
  }, []);

  // Ders ekle
  const handleAddLesson = async (e) => {
    e.preventDefault();
    await addDoc(collection(db, "lessonsReccurring"), {
      lessonType,
      date: Timestamp.fromDate(date),
      attendees: [],
    });
  };

  // Ders seç
  const handleSelectEvent = (event) => {
    setSelectedLesson(event);
    setSelectedAttendees(event.attendees || []);
  };

  const saveAttendance = async () => {
    if (!selectedLesson) return;
    try {
      const lessonRef = doc(db, "lessonsReccurring", selectedLesson.id.split("_")[0]);
  
      // önce eski kayıtları al
      const previousAttendees = selectedLesson.attendees || [];
      const currentAttendees = selectedAttendees;
  
      const added = currentAttendees.filter(id => !previousAttendees.includes(id));
      const removed = previousAttendees.filter(id => !currentAttendees.includes(id));
  
      // 1) dersi güncelle
      await updateDoc(lessonRef, { attendees: currentAttendees });
  
      // 2) eklenenler için kullanıcı güncelle
      for (const memberId of added) {
        const member = members.find(m => m.id === memberId);
        if (!member) continue;
  
        await updateDoc(doc(db, "kullanici", memberId), {
          attendedLessons: (member.attendedLessons || 0) + 1,
          remainingLessons: Math.max(0, (member.remainingLessons || member.monthlyLessons) - 1),
        });
      }
  
      // 3) çıkarılanlar için kullanıcı güncelle
      for (const memberId of removed) {
        const member = members.find(m => m.id === memberId);
        if (!member) continue;
  
        await updateDoc(doc(db, "kullanici", memberId), {
          attendedLessons: Math.max(0, (member.attendedLessons || 0) - 1),
          remainingLessons: (member.remainingLessons || member.monthlyLessons) + 1,
        });
      }
  
      setSelectedLesson(null);
      setSelectedAttendees([]);
    } catch (err) {
      console.error("Katılım kaydı hatası:", err);
    }
  };

  const deleteLesson = async (id) => {
    try {
      await deleteDoc(doc(db, "lessonsReccurring", id.split("_")[0]));
    } catch (err) {
      console.error("Ders silme hatası:", err);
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
          <select
            value={lessonType}
            onChange={(e) => setLessonType(e.target.value)}
          >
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

      {/* Takvim */}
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
            style={{ height: "100%" }}
            onSelectEvent={handleSelectEvent}
            min={new Date(2025, 0, 1, 9, 0)}
            max={new Date(2025, 0, 1, 23, 0)}
            culture="tr"
            //style={{ height: "100%", fontSize: "18px" }}
            eventPropGetter={(event) => {
              let backgroundColor = "gray";
              if (event.lessonType === "erkek") backgroundColor = "#4A90E2";
              if (event.lessonType === "kadın") backgroundColor = "#E91E63";
              if (event.lessonType === "çocuk") backgroundColor = "#4CAF50";
              return { style: { backgroundColor, color: "white" } };
            }}
          />
        </div>

        {/* Sağ panel */}
        {selectedLesson && (
          <div style={{ flex: 1.5, borderLeft: "1px solid #ddd", padding: 20 }}>
            <h3>{selectedLesson.title}</h3>
            <p>{selectedLesson.start.toLocaleString("tr-TR")}</p>
            <h4>Katılımcılar</h4>
            <Select
              isMulti
              options={members
                .filter((m) => m.type === selectedLesson.lessonType)
                .map((m) => ({ value: m.id, label: `${m.name} (${m.type})` }))}
              value={selectedAttendees.map((id) => {
                const m = members.find((mem) => mem.id === id);
                return m ? { value: m.id, label: `${m.name} (${m.type})` } : null;
              }).filter(Boolean)}
              onChange={(opts) => setSelectedAttendees(opts.map((o) => o.value))}
            />
            <button onClick={() => deleteLesson(selectedLesson.id)}>Bu Dersi Sil</button>
            <button onClick={saveAttendance}>Katılımı Kaydet</button>
          </div>
        )}
      </div>
    </div>
  );
}
