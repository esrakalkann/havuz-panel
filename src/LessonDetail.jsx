import { useState } from "react";
import { updateDoc, doc } from "firebase/firestore";
import { db } from "./firebase";

function LessonDetail({ lesson, members }) {
  const [search, setSearch] = useState("");

  const filteredMembers = members.filter((m) =>
    lesson.lessonType === "çocuk" ? m.type === "çocuk" :
    lesson.lessonType === "kadın" ? m.type === "kadın" :
    m.type === "erkek"
  );

  const handleAddMember = async (member) => {
    try {
      const lessonRef = doc(db, "lessonsReccurring", lesson.id);
      await updateDoc(lessonRef, {
        members: [...lesson.members, member.name],
      });
    } catch (err) {
      console.error("Üye ekleme hatası:", err);
    }
  };

  return (
    <div>
      <h3>{lesson.lessonType} - {new Date(lesson.date.seconds * 1000).toLocaleDateString()}</h3>
      <input
        type="text"
        placeholder="Üye ara..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <ul>
        {filteredMembers
          .filter((m) => m.name.toLowerCase().includes(search.toLowerCase()))
          .map((m) => (
            <li key={m.id}>
              {m.name} <button onClick={() => handleAddMember(m)}>Ekle</button>
            </li>
          ))}
      </ul>
    </div>
  );
}

export default LessonDetail;