export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly pythonException: string;
  readonly context: Record<string, unknown>;

  constructor(
    message: string,
    code = 'DOMAIN_ERROR',
    httpStatus = 400,
    pythonException = 'RentalError',
    context: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.pythonException = pythonException;
    this.context = context;
  }
}

export class RenterNotFoundError extends DomainError {
  constructor(message = 'Penyewa tidak terdaftar atau tidak aktif', context: Record<string, unknown> = {}) {
    super(message, 'RENTER_NOT_FOUND', 404, 'PenyewaTidakTerdaftarError', context);
  }
}

export class VehicleNotFoundError extends DomainError {
  constructor(message = 'Kendaraan tidak ditemukan', context: Record<string, unknown> = {}) {
    super(message, 'VEHICLE_NOT_FOUND', 404, 'RentalError', context);
  }
}

export class VehicleAlreadyRentedError extends DomainError {
  constructor(message = 'Kendaraan sedang disewa', context: Record<string, unknown> = {}) {
    super(message, 'VEHICLE_ALREADY_RENTED', 409, 'KendaraanSedangDisewaError', context);
  }
}

export class VehicleUnavailableError extends DomainError {
  constructor(message = 'Kendaraan tidak tersedia untuk disewa', context: Record<string, unknown> = {}) {
    super(message, 'VEHICLE_UNAVAILABLE', 409, 'KendaraanSedangDisewaError', context);
  }
}

export class InvalidLicenseError extends DomainError {
  constructor(message = 'SIM penyewa tidak valid', context: Record<string, unknown> = {}) {
    super(message, 'INVALID_LICENSE', 422, 'SIMTidakValidError', context);
  }
}

export class RentalNotFoundError extends DomainError {
  constructor(message = 'Transaksi sewa tidak ditemukan', context: Record<string, unknown> = {}) {
    super(message, 'RENTAL_NOT_FOUND', 404, 'RentalError', context);
  }
}

export class RentalAlreadyReturnedError extends DomainError {
  constructor(message = 'Kendaraan sudah dikembalikan sebelumnya', context: Record<string, unknown> = {}) {
    super(message, 'RENTAL_ALREADY_RETURNED', 409, 'SewaSudahSelesaiError', context);
  }
}

export class ValidationDomainError extends DomainError {
  constructor(
    message: string,
    context: Record<string, unknown> = {},
    pythonException = 'RentalError',
  ) {
    super(message, 'VALIDATION_ERROR', 422, pythonException, context);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Sesi tidak valid atau telah berakhir', context: Record<string, unknown> = {}) {
    super(message, 'UNAUTHORIZED', 401, 'RentalError', context);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Anda tidak memiliki hak akses untuk tindakan ini', context: Record<string, unknown> = {}) {
    super(message, 'FORBIDDEN', 403, 'RentalError', context);
  }
}
