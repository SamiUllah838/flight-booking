export const DEFAULT_META = {
    aircraft: {
        model: 'Airbus A320-214neo',
        registration: 'AP-SLN',
        airline: 'SkyLine Aviation',
        legalName: 'SkyLine Aviation Pvt. Ltd.',
        iataCode: 'SL',
        ntn: 'NTN-7841920-4',
        rows: 10,
        cols: 6,
        totalSeats: 60,
        firstClassRows: 2,
        exitRows: [2],
        cruiseSpeed: '840 km/h',
        range: '6,150 km',
        engines: '2× CFM LEAP-1A',
        wifi: 'High-Speed Ka-Band'
    },
    fares: {
        firstClass: 15000,
        economy: 8000,
        taxRateIncluded: 0.12,
        cancellationFeeRate: 0.2
    },
    flights: [
        {
            code: 'SL-402',
            from: 'KHI', fromCity: 'Karachi', fromAirport: 'Jinnah International (T1)',
            to: 'DXB', toCity: 'Dubai', toAirport: 'Dubai International (T3)',
            departure: '09:30', arrival: '11:45', boarding: '08:45', gate: 'B-14',
            duration: '2h 15m', distance: '1,188 km', status: 'On Time'
        },
        {
            code: 'SL-718',
            from: 'ISB', fromCity: 'Islamabad', fromAirport: 'Islamabad International',
            to: 'DXB', toCity: 'Dubai', toAirport: 'Dubai International (T3)',
            departure: '14:20', arrival: '17:10', boarding: '13:35', gate: 'A-07',
            duration: '3h 20m', distance: '1,934 km', status: 'On Time'
        },
        {
            code: 'SL-905',
            from: 'LHE', fromCity: 'Lahore', fromAirport: 'Allama Iqbal International',
            to: 'DOH', toCity: 'Doha', toAirport: 'Hamad International',
            departure: '21:15', arrival: '23:30', boarding: '20:30', gate: 'C-04',
            duration: '3h 15m', distance: '1,960 km', status: 'Scheduled'
        }
    ],
    addons: [
        { id: 'baggage', name: 'Extra 15 kg Baggage', price: 2200, per: 'passenger', icon: 'luggage', desc: 'Priority tagged checked allowance' },
        { id: 'meal', name: 'Signature Hot Meal', price: 950, per: 'passenger', icon: 'meal', desc: 'Chef-curated onboard dining tray' },
        { id: 'priority', name: 'Priority Boarding', price: 1200, per: 'passenger', icon: 'bolt', desc: 'Fast-track security & Group 1 boarding' },
        { id: 'lounge', name: 'SkyLine Lounge Access', price: 2800, per: 'passenger', icon: 'lounge', desc: 'Executive buffet, Wi-Fi & showers' },
        { id: 'insurance', name: 'Flex Travel Shield', price: 750, per: 'passenger', icon: 'shield', desc: 'Delay & baggage protection' }
    ],
    promoHints: [
        { code: 'SKY10', label: '10% Off' },
        { code: 'FIRST15', label: '15% First Class', minClass: 'First Class' },
        { code: 'WELCOME500', label: 'Rs. 500 Off' }
    ]
};

export function formatPKR(value, decimals = 0) {
    const num = Number(value || 0);
    return `Rs. ${num.toLocaleString('en-PK', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    })}`;
}

export function seatLabel(row, col) {
    return `${row + 1}${String.fromCharCode(65 + col)}`;
}

export function seatPosition(col) {
    if (col === 0 || col === 5) return 'Window';
    if (col === 2 || col === 3) return 'Aisle';
    return 'Middle';
}

export function seatClassName(row, firstRows = 2) {
    return row < firstRows ? 'First Class' : 'Economy';
}

export function isExitRow(row, exitRows = [2]) {
    return exitRows.includes(row);
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatDateTime(iso) {
    const d = iso ? new Date(iso) : new Date();
    return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
}
