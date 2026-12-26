/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
        legible: ['"Atkinson Hyperlegible"', '"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        luminous: "0 20px 50px -15px rgba(37, 99, 235, 0.14), 0 4px 16px -4px rgba(15, 23, 42, 0.06)",
        card: "0 10px 30px -10px rgba(30, 58, 138, 0.10), 0 2px 8px -2px rgba(15, 23, 42, 0.04)",
      },
    },
  },
  plugins: [],
};
