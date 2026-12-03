const express = require("express");
const session = require("express-session");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3000;
const DB_FILE = path.join(__dirname, "campus-data.json");

app.use(express.json());

app.use(session({
  secret: process.env.SESSION_SECRET || "campus-bites-demo-secret-change-this",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax"
  }
}));

const defaultFoods = [
  {id:1,name:"Cheese Burger",category:"Snacks",price:60,emoji:"🍔"},
  {id:2,name:"Margherita Pizza",category:"Pizza",price:120,emoji:"🍕"},
  {id:3,name:"French Fries",category:"Snacks",price:50,emoji:"🍟"},
  {id:4,name:"Cold Coffee",category:"Drinks",price:70,emoji:"🥤"},
  {id:5,name:"Veg Sandwich",category:"Snacks",price:45,emoji:"🥪"},
  {id:6,name:"Veg Thali",category:"Meals",price:100,emoji:"🍱"},
  {id:7,name:"Chocolate Shake",category:"Drinks",price:80,emoji:"🥛"},
  {id:8,name:"Paneer Roll",category:"Meals",price:75,emoji:"🌯"}
];

function readDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    const initial = {foods:defaultFoods,orders:[],nextOrderId:1001};
    fs.writeFileSync(DB_FILE, JSON.stringify(initial,null,2));
    return initial;
  }
}

function saveDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data,null,2));
}

function adminOnly(req,res,next) {
  if (!req.session.isAdmin) {
    return res.status(401).json({message:"Please login as admin."});
  }
  next();
}

app.get("/api/foods", (req,res) => {
  res.json({foods:readDB().foods});
});

app.post("/api/orders", (req,res) => {
  const {customerName,phone,note,items,paymentMethod} = req.body;

  if (!customerName || !/^\d{10}$/.test(String(phone || ""))) {
    return res.status(400).json({message:"Enter a valid name and 10-digit phone number."});
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({message:"Your cart is empty."});
  }

  const db = readDB();
  const orderItems = [];

  for (const item of items) {
    const food = db.foods.find(f => f.id === Number(item.foodId));
    const quantity = Number(item.quantity);

    if (!food || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return res.status(400).json({message:"Invalid food item or quantity."});
    }

    orderItems.push({
      foodId:food.id,
      name:food.name,
      price:food.price,
      quantity
    });
  }

  const total = orderItems.reduce((sum,item) =>
    sum + item.price * item.quantity, 0
  );

  const order = {
    id:db.nextOrderId++,
    customerName:String(customerName).trim().slice(0,60),
    phone:String(phone),
    note:String(note || "").slice(0,300),
    items:orderItems,
    total,
    paymentMethod:"Cash at Canteen",
    status:"Received",
    createdAt:new Date().toISOString()
  };

  db.orders.push(order);
  saveDB(db);

  req.session.customerOrders = req.session.customerOrders || [];
  req.session.customerOrders.push(order.id);

  res.status(201).json({
    message:"Order placed successfully!",
    orderId:order.id
  });
});

app.get("/api/orders/:id", (req,res) => {
  const db = readDB();
  const order = db.orders.find(o => o.id === Number(req.params.id));

  if (!order) {
    return res.status(404).json({message:"Order not found."});
  }

  res.json({order:{
    id:order.id,
    status:order.status,
    total:order.total
  }});
});

app.get("/api/my-orders", (req,res) => {
  const db = readDB();
  const ids = req.session.customerOrders || [];
  const orders = db.orders
    .filter(o => ids.includes(o.id))
    .map(o => ({
      id:o.id,
      status:o.status,
      total:o.total
    }));

  res.json({orders});
});

app.post("/api/admin/login", (req,res) => {
  const username = process.env.ADMIN_USER || "admin";
  const password = process.env.ADMIN_PASSWORD || "campus123";

  if (
    req.body.username === username &&
    req.body.password === password
  ) {
    req.session.isAdmin = true;
    return res.json({message:"Admin login successful."});
  }

  res.status(401).json({message:"Incorrect username or password."});
});

app.post("/api/admin/logout", (req,res) => {
  req.session.destroy(() => {
    res.json({message:"Logged out."});
  });
});

app.get("/api/admin/orders", adminOnly, (req,res) => {
  res.json({orders:readDB().orders.slice().reverse()});
});

app.patch("/api/admin/orders/:id", adminOnly, (req,res) => {
  const allowed = ["Received","Preparing","Ready","Completed","Cancelled"];
  const {status} = req.body;

  if (!allowed.includes(status)) {
    return res.status(400).json({message:"Invalid order status."});
  }

  const db = readDB();
  const order = db.orders.find(o => o.id === Number(req.params.id));

  if (!order) {
    return res.status(404).json({message:"Order not found."});
  }

  order.status = status;
  saveDB(db);

  res.json({message:"Order status updated.",order});
});

app.use(express.static(__dirname));

app.get("/", (req,res) => {
  res.sendFile(path.join(__dirname,"index.html"));
});

const Port = process.env.PORT||3000;

 app.listen(PORT,'0.0.0.0',()=>{
   console.log('Campus Bites is running on port${PORT}');
});