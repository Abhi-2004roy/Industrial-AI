import mongoose from 'mongoose';

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please add a company name'],
      unique: true,
      trim: true,
      maxlength: [120, 'Company name cannot be more than 120 characters'],
    },
    normalizedName: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    inviteCode: {
      type: String,
      required: [true, 'Please add an invite code'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Derive a stable, case-insensitive unique key from the company name.
companySchema.pre('validate', function (next) {
  if (this.name && !this.normalizedName) {
    this.normalizedName = this.name.trim().toLowerCase();
  }
  next();
});

const Company = mongoose.model('Company', companySchema, 'companies');
export default Company;
