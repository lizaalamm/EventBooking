// mongosh mongodb://localhost:27017/eventapp commands.js
const c=db.getSiblingDB('eventapp').feedback;
c.insertMany(Array.from({length:20},(_,i)=>({eventId:i%12+1,user:'seed'+i,rating:i%5+1,comment:'Feedback '+(i+1),createdAt:new Date()})));
printjson(c.find({user:'seed0'}).toArray());
c.updateOne({user:'seed0'},{$set:{rating:5}});
printjson(c.find({user:'seed0'}).toArray());
c.insertOne({eventId:1,user:'temp',rating:3,comment:'delete me',createdAt:new Date()});
printjson(c.deleteOne({user:'temp'}));
print(c.countDocuments());
