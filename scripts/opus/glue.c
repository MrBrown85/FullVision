/* The four calls shared/audio-squeeze-opus.js makes that libopus has no plain form of: opus_*_ctl is variadic,
   which WebAssembly cannot call from JavaScript, so each request is wrapped with one int in or out.
   Everything else the glue calls is libopus's own (opus_encoder_init, opus_encode, opus_decode, ...). */
#include <opus.h>

int opus_encoder_ctl_set(OpusEncoder *st, int request, int value) { return opus_encoder_ctl(st, request, value); }

int opus_encoder_ctl_get(OpusEncoder *st, int request) {
  opus_int32 value = 0;
  int err = opus_encoder_ctl(st, request, &value);
  return err < 0 ? err : value;
}

int opus_decoder_ctl_set(OpusDecoder *st, int request, int value) { return opus_decoder_ctl(st, request, value); }

int opus_decoder_ctl_get(OpusDecoder *st, int request) {
  opus_int32 value = 0;
  int err = opus_decoder_ctl(st, request, &value);
  return err < 0 ? err : value;
}
