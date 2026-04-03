import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCwx43y2eyrCa0mbbhMxxpi5zq_507FH9w",
  authDomain: "among-us---irl.firebaseapp.com",
  projectId: "among-us---irl",
  storageBucket: "among-us---irl.firebasestorage.app",
  messagingSenderId: "494825246260",
  appId: "1:494825246260:web:be27013925aa437aeec461",
  measurementId: "G-6DF27SYNDG",
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
