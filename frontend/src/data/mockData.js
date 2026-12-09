
import imagen2 from '../assets/img/imagen2.png'
import imagen3 from '../assets/img/imagen3.png'
import imagen4 from '../assets/img/imagen4.png'
import imagen5 from '../assets/img/imagen5.png'
import imagen6 from '../assets/img/imagen6.png'
import imagen7 from '../assets/img/imagen7.png'
import imagen8 from '../assets/img/imagen 8.png'
import imagen9 from '../assets/img/imagen9.png'
import imagen10 from '../assets/img/imagen10.png'


export const carouselSlides = [
  { id: 1, title: "Workstations de Alto Rendimiento", description: "Computadores de escritorio para trabajo, desarrollo y productividad.", image: imagen2 },
  { id: 2, title: "Laptops Gamer", description: "Laptops con gráficos dedicados para juegos y tareas exigentes.", image: imagen3 },
  { id: 3, title: "Laptops Ejecutivas", description: "Equipos ligeros para oficina, estudio y trabajo diario.", image: imagen4 },
  { id: 4, title: "Equipos de Escritorio", description: "Computadores de escritorio para oficina y espacios de trabajo.", image: imagen5 },
  { id: 5, title: "Teclados Mecánicos", description: "Teclados con iluminación y teclas cómodas para escribir y jugar.", image: imagen6 },
  { id: 6, title: "Monitores Profesionales", description: "Monitores para diseño, estudio y productividad.", image: imagen7 },
  { id: 7, title: "Almacenamiento SSD", description: "Unidades SSD para guardar archivos y mejorar la velocidad del equipo.", image: imagen8 },
  { id: 8, title: "Diademas y Audio", description: "Diademas con micrófono para llamadas, reuniones y juegos.", image: imagen9 },
  { id: 9, title: "Hubs USB-C y Adaptadores", description: "Amplía las conexiones de tu laptop con puertos adicionales.", image: imagen10 },
];


export const initialProducts = [
  { id: 1, name: "Laptop ProBook X15", category: "Laptops", specs: "Intel Core i7, 16GB RAM, 1TB SSD", price: 4200000, status: "Activo", image: "" },
  { id: 2, name: "PC Escritorio Titan Tower", category: "Escritorio", specs: "Ryzen 9, RTX 4070, 32GB RAM", price: 6800000, status: "Activo", image: "" },
  { id: 3, name: "Teclado Mecánico KeyChron K2", category: "Accesorios", specs: "Switch Brown, Bluetooth / USB-C", price: 380000, status: "Activo", image: "" },
  { id: 4, name: "Mouse Logitech MX Master 3S", category: "Accesorios", specs: "8000 DPI, Silencioso, Recargable", price: 450000, status: "Activo", image: "" },
  { id: 5, name: "Laptop Gamer Nitro V16", category: "Laptops", specs: "Core i9, RTX 4060, 165Hz", price: 5400000, status: "Activo", image: "" },
  { id: 6, name: "PC All-in-One Studio 27", category: "Escritorio", specs: "Pantalla 27'' 4K, Core i5, 16GB RAM", price: 3900000, status: "Inactivo", image: "" },
];


export const ORDER_STATUSES = ["Pendiente", "Realizado", "En proceso", "Entrega", "Cancelado"];


export const initialOrders = [
  {
    id: 1,
    userId: 3,
    date: "2026-11-20",
    status: "Realizado",
    items: [
      { name: "Teclado Mecánico KeyChron K2", price: 380000, qty: 1 },
      { name: "Mouse Logitech MX Master 3S", price: 450000, qty: 1 },
    ],
  },
];
