const errorMiddleware = (err, req, res, next) => {
    console.error(err);

    // Invalid MongoDB ObjectId
    if (err.name === "CastError") {
        return res.status(400).json({
            message: "Invalid ID"
        });
    }

    // Mongoose validation error
    if (err.name === "ValidationError") {
        return res.status(400).json({
            message: "Validation failed",
            error: err.message
        });
    }

    // Duplicate MongoDB field
    if (err.code === 11000) {
        return res.status(400).json({
            message: "Duplicate value already exists"
        });
    }

    // Default server error
    res.status(500).json({
        message: "Something went wrong",
        error: err.message
    });
};

module.exports = errorMiddleware;