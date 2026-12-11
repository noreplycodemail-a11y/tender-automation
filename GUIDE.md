# Admin panel kaise use karein

## Start
1. `npm start` chalao, http://127.0.0.1:3000 kholo, login karo.
2. **Bidding** page par settings check karo aur **Apply** dabao.
3. **Open browser** dabao, portal me login karo, **E-Bidding** kholo, filter lagao, **Search** dabao.
4. Bas. Bid Amount field active hote hi apne aap bhar jayega. Panel me kuch select nahi karna.

## Settings ka matlab
- **Freight (Weighted) + 5**: 638 hai to 643 bharega. Number badal sakte ho (minus bhi, jaise -5).
- **All orders in the list**: har row me bharega.
- **Only the order selected on the portal**: jis row ka radio button dabaoge, sirf usme.
- **Auto fill on**: band karoge to kuch nahi bharega.
- **Click Save automatically**: OFF ho to Save aap dabao. ON ho to amount bharne ke baad Save button clickable hote hi click hoga, confirmation popup me **Yes** bhi automatically click hoga, aur portal ka response Live activity/History me log hoga.

Jis field me aapne khud amount likha hai, use bot nahi badalta. Sirf 0 ya khali field bharta hai.

## Logs
Page khulna, list aana, click, filter badalna, amount bharna aur portal message apne aap **Live activity** aur **History** me aate hain. Login page ke click aur password record nahi hote.

## Dhyan rakho
- Pehle Auto Save OFF rakhkar check karo.
- **All orders** ke saath Auto Save ON karne par saare orders par bid lag sakti hai.
- Portal automation allow karta hai ya nahi, confirm kar lo.
npx playwright install chromium