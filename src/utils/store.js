const { v4: uuid } = require("uuid");

const users = [
  { id:"u1", firstName:"Alice",  lastName:"Johnson", email:"alice@example.com",  age:28, role:"admin",  status:"active",   createdAt:"2024-01-10T00:00:00Z", address:{city:"New York", country:"US"} },
  { id:"u2", firstName:"Bob",    lastName:"Smith",   email:"bob@example.com",    age:34, role:"user",   status:"active",   createdAt:"2024-02-15T00:00:00Z", address:{city:"London",   country:"GB"} },
  { id:"u3", firstName:"Carol",  lastName:"White",   email:"carol@example.com",  age:25, role:"user",   status:"inactive", createdAt:"2024-03-01T00:00:00Z", address:{city:"Toronto",  country:"CA"} },
  { id:"u4", firstName:"David",  lastName:"Lee",     email:"david@example.com",  age:31, role:"editor", status:"active",   createdAt:"2024-03-20T00:00:00Z", address:{city:"Sydney",   country:"AU"} },
  { id:"u5", firstName:"Emma",   lastName:"Davis",   email:"emma@example.com",   age:27, role:"user",   status:"active",   createdAt:"2024-04-05T00:00:00Z", address:{city:"Paris",    country:"FR"} },
];

const products = [
  { id:"p1", name:"GraphQL Course",      price:49.99,  category:"education", stock:999, rating:4.8, tags:["graphql","api"],    active:true,  createdAt:"2024-01-20T00:00:00Z" },
  { id:"p2", name:"Node.js Masterclass", price:59.99,  category:"education", stock:999, rating:4.7, tags:["nodejs","js"],      active:true,  createdAt:"2024-02-10T00:00:00Z" },
  { id:"p3", name:"React Pro Bundle",    price:79.99,  category:"education", stock:999, rating:4.9, tags:["react","frontend"], active:true,  createdAt:"2024-03-05T00:00:00Z" },
  { id:"p4", name:"Dev Keyboard",        price:149.00, category:"hardware",  stock:42,  rating:4.5, tags:["keyboard"],         active:true,  createdAt:"2024-03-15T00:00:00Z" },
  { id:"p5", name:"Legacy API Guide",    price:9.99,   category:"education", stock:999, rating:3.2, tags:["legacy"],           active:false, createdAt:"2023-06-01T00:00:00Z" },
];

const requestLog = [];
function logRequest(e) { requestLog.unshift({ id:uuid().slice(0,8), ts:new Date().toISOString(), ...e }); if(requestLog.length>1000) requestLog.pop(); }
function getLogs(limit=100, version="") { let l=requestLog.slice(0,limit); return version ? l.filter(x=>x.version===version) : l; }

const versionHits = { v1:0, v2:0 };
function bumpVersion(v) { versionHits[v] = (versionHits[v]||0)+1; }
function getVersionHits() { return {...versionHits}; }

const deprecationLog = [];
function logDeprecation(e) { deprecationLog.unshift({ id:uuid().slice(0,8), ts:new Date().toISOString(), ...e }); if(deprecationLog.length>500) deprecationLog.pop(); }
function getDeprecationLog(limit=50) { return deprecationLog.slice(0,limit); }

module.exports = { users, products, logRequest, getLogs, bumpVersion, getVersionHits, logDeprecation, getDeprecationLog };
