# 💱 Forex Exchange Calculator (FX-Calculator)

#### Stop losing money to hidden fees.
Banks often bury 2.5% in FX markups, $25 SWIFT charges, and landing fees inside your international transfers. FX-Calculator surfaces every deduction line by line so you keep what's yours. Compare traditional banking routes against modern fintech rails side-by-side.


### 🌟 Key Features
Side-by-Side Comparison: Instantly compare transfer costs between Traditional Banks (e.g., Wells Fargo) and Fintech rails (e.g., Wise).


* **Side-by-Side Comparison**: Instantly compare transfer costs between Traditional Banks (e.g., Wells Fargo) and Fintech rails (e.g., Wise).
* **Transparent Breakdowns**: See exactly where your money goes, including hidden exchange rate markups and flat fees.
* **Multi-Currency Support**: Pick from 30+ global currencies to find the best rates worldwide.
* **Live & Offline Modes**: Uses bundled offline rates by default for instant estimates, with live European Central Bank (ECB) data available via a Python backend connection.
* **No Strings Attached**: Start using the tool instantly with zero signups or email harvesting required.

### 🛠️ Tech Stack

**Frontend:**
* **React**
* **TypeScript**
* **Vite**
* **Tailwind CSS**

**Backend:**
* **Python**
* **Live ECB (European Central Bank) Data Integration**

### 🚀 Getting Started

Follow these instructions to set up the project locally on your machine.

#### Prerequisites
* **Node.js** installed
* **Python 3.x** installed

#### 1. Clone the Repository

```bash
git clone https://github.com/rajaditya0806/Forex-Exchange-Calculator.git
cd Forex-Exchange-Calculator
```

#### 2. Frontend Setup

Install the required Node dependencies and start the Vite development server:

```bash
# Install dependencies
npm install clsx tailwind-merge lucide-react


# Start the development server
npm run dev
```

The frontend will typically be running on `http://localhost:5173`.

#### 3. Backend Setup (For Live ECB Data)

First, ensure you have the required dependencies installed:

```bash
pip install fastapi uvicorn[standard] httpx pydantic python-dotenv
```

To enable live exchange rates, you need to start the Python backend. 
```bash
# Navigate to the backend directory
cd backend

# Create a virtual environment
python -m venv venv

# Activate the virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install Python dependencies
pip install -r requirements.txt

# Run the backend server
python main.py
```
*Note: If the backend is not running, the application will gracefully fall back to using bundled offline rates.*

## 📂 Project Structure
```Plaintext
Forex-Exchange-Calculator/
├── backend/                # Python backend for live ECB data fetching
│   ├── venv/               # Virtual environment
│   ├── main.py             # Backend server entry point
│   └── requirements.txt    # Python dependencies
├── src/                    # React frontend source code
│   ├── App.tsx             # Main application component
│   ├── index.css           # Global styles and Tailwind imports
│   └── main.tsx            # React DOM rendering
├── package.json            # Node dependencies and scripts
├── tailwind.config.js      # Tailwind CSS configuration
└── vite.config.ts          # Vite configuration
```
### 🤝 Contributing
Contributions, issues, and feature requests are welcome!




