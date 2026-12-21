import { state } from '../state.js';

export function calculateSeatFare(row) {
    return row < state.meta.aircraft.firstClassRows
        ? state.meta.fares.firstClass
        : state.meta.fares.economy;
}

export function calculateBookingTotal(seats) {
    return seats.reduce((total, seat) => total + calculateSeatFare(seat.row), 0);
}
