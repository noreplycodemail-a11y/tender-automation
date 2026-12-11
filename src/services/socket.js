// Socket.IO instance ek jagah se sabko milta hai (live logs / status UI ko bhejne ke liye)
let io = null;
export const setIO = (instance) => { io = instance; };
export const emit = (event, payload) => { if (io) io.emit(event, payload); };
