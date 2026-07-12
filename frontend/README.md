# Voting System Frontend

Professional, real-time voting frontend built with React, Vite, and Lucide Icons.

## Setup

1.  **Install Dependencies**:
    ```bash
    npm install
    ```

2.  **Start Development Server**:
    ```bash
    npm run dev
    ```
    Access the app at `http://localhost:5173`.

## Features

-   **Election Commissioner Portal**:
    -   Secure Login.
    -   Create Elections (Dynamic Posts/Candidates).
    -   Upload Voter Data via Excel.
    -   Real-time Election Status & Results.
-   **Voter Portal**:
    -   Secure Login (Email + Referral Code).
    -   View Live Election Candidates.
    -   One-Time Voting with OTP verification.

## Technology Stack

-   **React** (Vite)
-   **Vanilla CSS** (Variables, Modern Reset)
-   **React Router DOM** (Routing)
-   **Axios** (API Client)
-   **Lucide React** (Icons)
-   **React Toastify** (Notifications)

## Note on Backend

A minor modification was made to `backend/controllers/electionController.js` (`getElectionStatus`) to allow voters to view candidates before voting.
