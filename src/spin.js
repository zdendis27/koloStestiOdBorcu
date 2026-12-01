const express = require('express');                                                                                                                                                
    const crypto = require('crypto');                                                                                                                                                  
    const db = require('./db');                                                                                                                                                        
    const { requireAuth } = require('./auth');                                                                                                                                         
                                                                                                                                                                                       
    const router = express.Router();                                                                                                                                                   
                                                                                                                                                                                       
    const SPIN_COST = 10;                                                                                                                                                              
                                                                                                                                                                                       
    // Segmenty kola. weight = pravděpodobnost (součet 100).                                                                                                                           
    // Pořadí musí odpovídat pořadí na frontendu.                                                                                                                                      
    const SEGMENTS = [                                                                                                                                                                 
      { label: '0 coinů', prize: 0, weight: 30 },                                                                                                                                      
      { label: '5 coinů', prize: 5, weight: 25 },                                                                                                                                      
      { label: '10 coinů', prize: 10, weight: 20 },                                                                                                                                    
      { label: '20 coinů', prize: 20, weight: 15 },                                                                                                                                    
      { label: '50 coinů', prize: 50, weight: 7 },                                                                                                                                     
      { label: '100 coinů', prize: 100, weight: 3 },                                                                                                                                   
    ];                                                                                                                                                                                 
                                                                                                                                                                                       
    function pickSegment() {                                                                                                                                                           
      const total = SEGMENTS.reduce((s, x) => s + x.weight, 0);                                                                                                                        
      let r = crypto.randomInt(total);                                                                                                                                                 
      for (let i = 0; i < SEGMENTS.length; i++) {                                                                                                                                      
        if (r < SEGMENTS[i].weight) return i;                                                                                                                                          
        r -= SEGMENTS[i].weight;                                                                                                                                                       
      }                                                                                                                                                                                
      return 0;                                                                                                                                                                        
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    const getUser = db.prepare('SELECT balance FROM users WHERE id = ?');                                                                                                              
    const updateBalance = db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?');                                                                                           
    const insertSpin = db.prepare(                                                                                                                                                     
      'INSERT INTO spins (user_id, cost, prize, label) VALUES (?, ?, ?, ?)'                                                                                                            
    );                                                                                                                                                                                 
                                                                                                                                                                                       
    // Vše v jedné transakci: buď se provede celé, nebo nic                                                                                                                            
    const doSpin = db.transaction((userId) => {                                                                                                                                        
      const user = getUser.get(userId);                                                                                                                                                
      if (!user || user.balance < SPIN_COST) return null;                                                                                                                              
                                                                                                                                                                                       
      const index = pickSegment();                                                                                                                                                     
      const seg = SEGMENTS[index];                                                                                                                                                     
                                                                                                                                                                                       
      updateBalance.run(seg.prize - SPIN_COST, userId);                                                                                                                                
      insertSpin.run(userId, SPIN_COST, seg.prize, seg.label);                                                                                                                         
                                                                                                                                                                                       
      return {                                                                                                                                                                         
        index,                                                                                                                                                                         
        label: seg.label,                                                                                                                                                              
        prize: seg.prize,                                                                                                                                                              
        balance: getUser.get(userId).balance,                                                                                                                                          
      };                                                                                                                                                                               
    });                                                                                                                                                                                
                                                                                                                                                                                       
    // Konfigurace kola pro frontend (bez vah)                                                                                                                                         
    router.get('/wheel', (req, res) => {                                                                                                                                               
      res.json({                                                                                                                                                                       
        cost: SPIN_COST,                                                                                                                                                               
        segments: SEGMENTS.map((s) => ({ label: s.label, prize: s.prize })),                                                                                                           
      });                                                                                                                                                                              
    });                                                                                                                                                                                
                                                                                                                                                                                       
    // Zatočení: výsledek určuje jen server                                                                                                                                            
    router.post('/spin', requireAuth, (req, res) => {                                                                                                                                  
      const result = doSpin(req.session.userId);                                                                                                                                       
      if (!result) return res.status(402).json({ error: 'Nedostatek coinů' });                                                                                                         
      res.json(result);                                                                                                                                                                
    });                                                                                                                                                                                
             
    // Historie zatočení přihlášeného uživatele (posledních 50)                                                                                                                        
    router.get('/spins', requireAuth, (req, res) => {                                                                                                                                  
      const rows = db                                                                                                                                                                  
        .prepare(                                                                                                                                                                      
          'SELECT id, cost, prize, label, created_at FROM spins WHERE user_id = ? ORDER BY id DESC LIMIT 50'                                                                           
        )                                                                                                                                                                              
        .all(req.session.userId);                                                                                                                                                      
      res.json(rows);                                                                                                                                                                  
    });  

    module.exports = { router };