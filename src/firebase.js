// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyBcd6sGHrD5M8cq0RcUWqKAGZHxO_DlYXU",
    authDomain: "havuz-panel.firebaseapp.com",
    projectId: "havuz-panel",
    storageBucket: "havuz-panel.appspot.com",
    messagingSenderId: "522955525705",
    appId: "1:522955525705:web:fb6d84941de9db8b4e7998"
};

// Firebase başlat
const app = initializeApp(firebaseConfig);

// Firestore ve Auth export et
export const db = getFirestore(app);
export const auth = getAuth(app);