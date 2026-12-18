import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Jobs from "./pages/Jobs";
import ProtectedRoute from "./components/ProtectedRoute";
import Applications from "./pages/Applications";
import Interviews from "./pages/Interviews";
import Resume from "./pages/Resume";
import FindJobs from "./pages/FindJobs";
import Practice from "./pages/Practice";

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Login />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                <Route
                    path="/dashboard"
                    element={
                        <ProtectedRoute>
                            <Dashboard />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/jobs"
                    element={
                        <ProtectedRoute>
                            <Jobs />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/applications"
                    element={
                        <ProtectedRoute>
                            <Applications />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/interviews"
                    element={
                        <ProtectedRoute>
                            <Interviews />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/practice"
                    element={
                        <ProtectedRoute>
                            <Practice />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/find-jobs"
                    element={
                        <ProtectedRoute>
                            <FindJobs />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/resume"
                    element={
                        <ProtectedRoute>
                            <Resume />
                        </ProtectedRoute>
                    }
                />
            </Routes>
        </BrowserRouter>
    );
}

export default App;