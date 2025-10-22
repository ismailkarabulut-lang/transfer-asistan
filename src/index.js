import './index.css';  // <--- yalnızca bu satırla CSS'i bağla

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
