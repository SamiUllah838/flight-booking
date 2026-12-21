import { DEFAULT_META } from './config.js';

export const state = {
    meta: structuredClone(DEFAULT_META),
    activeFlightCode: DEFAULT_META.flights[0].code,
    seatMatrix: Array.from({ length: 10 }, () => Array(6).fill(false)),
    summary: {
        total: 60,
        booked: 0,
        available: 60,
        loadFactor: 0,
        first: { total: 12, booked: 0, available: 12 },
        economy: { total: 48, booked: 0, available: 48 },
        windowAvailable: 20,
        aisleAvailable: 20
    },
    seatFilter: 'all', // all | window | aisle | first | economy | exit
    selectedSeats: [], // [{ row, col, label, fare, name }]
    selectedAddons: [], // addon ids
    promoCode: '',
    appliedQuote: null,
    contact: {
        email: '',
        phone: '',
        travelDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
        paymentMethod: 'Card •••• 4242'
    },
    bookingStep: 1, // 1: seats+names, 2: extras+checkout, 3: issued
    lastReceipt: null,
    savedAdminPassword: '',
    adminManifest: [],
    adminAnalytics: null,
    pendingCancelTicket: null,
    seatChangeTicket: null // non-null when user is clicking a new seat on cabin map
};

export function getActiveFlight() {
    return state.meta.flights.find(f => f.code === state.activeFlightCode) || state.meta.flights[0];
}
