const express = require("express");
const mysql = require("mysql2");
const bodyParser = require("body-parser");
const fs = require('fs');
const path = require('path');

const app = express();

app.use(bodyParser.urlencoded({extended:true}));
app.use(express.static("public"));

// Helper function to render a styled response page
function renderResponse(title, messageHtml, linkHref, linkText) {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title} | Project Nexus</title>
    <link rel="stylesheet" href="/style.css">
  </head>
  <body>
    <div class="container" style="text-align: center;">
      <h2>${title}</h2>
      ${messageHtml}
      <div class="links" style="margin-top: 2rem;">
        <a href="${linkHref}">${linkText}</a>
      </div>
    </div>
  </body>
  </html>
  `;
}

// Global variable for the DB connection pool
let pool;

// Initialize Database Function
function initDatabase() {
  // First connect without specifying database to create it if it doesn't exist
  const initConn = mysql.createConnection({
      host: "localhost",
      user: "root",
      password: ""
  });

  initConn.connect((err) => {
    if (err) {
      console.error("MySQL connection error:", err.message);
      return;
    }
    console.log("Connected to MySQL Server.");
    
    initConn.query("CREATE DATABASE IF NOT EXISTS eventdb", (err) => {
      if (err) throw err;
      console.log("Database eventdb verified.");
      
      initConn.query("USE eventdb", (err) => {
        if (err) throw err;
        
        const createTableSql = `
          CREATE TABLE IF NOT EXISTS registrations (
            regno VARCHAR(20) PRIMARY KEY,
            name VARCHAR(100),
            events TEXT
          )
        `;
        
        initConn.query(createTableSql, (err) => {
          if (err) throw err;
          console.log("Registrations table verified.");
          initConn.end();
          
          // Now create the pool that the app will use
          pool = mysql.createPool({
            host: "localhost",
            user: "root",
            password: "",
            database: "eventdb",
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0
          });
          
          console.log("Ready for connections!");
        });
      });
    });
  });
}

initDatabase();

app.post("/register", (req, res) => {
    const regno = req.body.regno;
    const name = req.body.name;
    let events = req.body.events;

    // Handle the case where only one checkbox is selected (comes as a string) or none
    if (!events) {
        return res.send(renderResponse("Error", `<div class="message-box message-error">Please select at least one event.</div>`, "/registration.html", "&larr; Back to Form"));
    }
    
    if (typeof events === 'string') {
        events = [events]; // convert single event into array
    }

    if (events.length > 3) {
        return res.send(renderResponse("Error", `<div class="message-box message-error">Validation Error: Maximum 3 events allowed.</div>`, "/registration.html", "&larr; Back to Form"));
    }

    const eventList = events.join(", ");
    const checkQuery = "SELECT * FROM registrations WHERE regno = ?";

    pool.query(checkQuery, [regno], (err, results) => {
        if(err) {
            console.error(err);
            return res.send(renderResponse("Error", `<div class="message-box message-error">Database error occurred.</div>`, "/registration.html", "&larr; Try Again"));
        }

        if(results.length > 0){
            return res.send(renderResponse("Registration Failed", `<div class="message-box message-error">Participant with Register Number <strong>${regno}</strong> is already registered!</div>`, "/registration.html", "&larr; Back via Registration"));
        }

        const insertQuery = "INSERT INTO registrations (regno, name, events) VALUES (?, ?, ?)";

        pool.query(insertQuery, [regno, name, eventList], (err, result) => {
            if(err) {
                console.error(err);
                return res.send(renderResponse("Error", `<div class="message-box message-error">Failed to save registration.</div>`, "/registration.html", "&larr; Try Again"));
            }

            const successHtml = `
              <div class="message-box message-success">Registration Successful!</div>
              <div class="result-card">
                <div class="result-row"><span class="result-label">Reg Number:</span><span class="result-value">${regno}</span></div>
                <div class="result-row"><span class="result-label">Name:</span><span class="result-value">${name}</span></div>
                <div class="result-row"><span class="result-label">Events Booked:</span><span class="result-value" style="color: var(--primary)">${events.length}</span></div>
              </div>
            `;
            res.send(renderResponse("Success", successHtml, "/registration.html", "Register Another &rarr;"));
        });
    });
});

app.get("/search", (req, res) => {
    const regno = req.query.regno;

    if (!regno) {
        return res.send(renderResponse("Error", `<div class="message-box message-error">Please provide a register number.</div>`, "/admin.html", "&larr; Back to Search"));
    }

    const sql = "SELECT * FROM registrations WHERE regno = ?";

    pool.query(sql, [regno], (err, results) => {
        if(err) {
            console.error(err);
            return res.send(renderResponse("Error", `<div class="message-box message-error">Database error occurred.</div>`, "/admin.html", "&larr; Try Again"));
        }

        if(results.length === 0){
            return res.send(renderResponse("Not Found", `<div class="message-box message-error">Register Number <strong>${regno}</strong> does not exist in the system.</div>`, "/admin.html", "&larr; Search Again"));
        }

        const user = results[0];
        const resultHtml = `
          <div class="message-box message-success">Participant Found</div>
          <div class="result-card">
            <div class="result-row"><span class="result-label">Register Number</span><span class="result-value">${user.regno}</span></div>
            <div class="result-row"><span class="result-label">Full Name</span><span class="result-value">${user.name}</span></div>
            <div class="result-row" style="flex-direction: column; text-align: left; gap: 0.5rem; margin-top: 10px;">
              <span class="result-label" style="text-align: left;">Registered Events</span>
              <span class="result-value" style="text-align: left; max-width: 100%; color: var(--primary);">${user.events}</span>
            </div>
          </div>
        `;
        
        res.send(renderResponse("Search Result", resultHtml, "/admin.html", "&larr; Search Again"));
    });
});

// redirect root to registration page
app.get("/", (req, res) => {
  res.redirect("/registration.html");
});

app.listen(3000, () => {
    console.log("=======================================");
    console.log("Nexus Server Running on port 3000");
    console.log("Access it at: http://localhost:3000");
    console.log("=======================================");
});