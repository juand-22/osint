package utils

import (
	"testing"
	"time"
)

func TestParseAgeRange(t *testing.T) {
	now := time.Date(2026, time.November, 21, 12, 0, 0, 0, time.UTC)

	tests := []struct {
		name      string
		value     string
		wantAfter string
		wantUntil string
		wantOK    bool
	}{
		{name: "exact age", value: "20", wantAfter: "2005-11-21", wantUntil: "2006-11-21", wantOK: true},
		{name: "range ascending", value: "17-20", wantAfter: "2005-11-21", wantUntil: "2009-11-21", wantOK: true},
		{name: "range descending", value: "20-17", wantAfter: "2005-11-21", wantUntil: "2009-11-21", wantOK: true},
		{name: "zero", value: "0", wantAfter: "2025-11-21", wantUntil: "2026-11-21", wantOK: true},
		{name: "invalid text", value: "veinte", wantOK: false},
		{name: "too many parts", value: "20-21-22", wantOK: false},
		{name: "out of range", value: "121", wantOK: false},
		{name: "empty", value: "", wantOK: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, ok := ParseAgeRange(tt.value, now)
			if ok != tt.wantOK {
				t.Fatalf("ParseAgeRange() ok = %v, want %v", ok, tt.wantOK)
			}
			if !ok {
				return
			}
			if got.After != tt.wantAfter {
				t.Errorf("After = %q, want %q", got.After, tt.wantAfter)
			}
			if got.Until != tt.wantUntil {
				t.Errorf("Until = %q, want %q", got.Until, tt.wantUntil)
			}
		})
	}
}
