from django.core.exceptions import RequestDataTooBig
from django.core.files.uploadhandler import MemoryFileUploadHandler

MAX_DOCUMENT_SIZE = 5 * 1024 * 1024
MAX_MULTIPART_SIZE = MAX_DOCUMENT_SIZE + 256 * 1024


class BoundedMemoryUploadHandler(MemoryFileUploadHandler):
    """Keep accepted files in memory until the view encrypts them."""

    def handle_raw_input(self, input_data, META, content_length, boundary, encoding=None):
        if content_length > MAX_MULTIPART_SIZE:
            raise RequestDataTooBig("Multipart request exceeds the document size limit.")
        self.activated = True

    def receive_data_chunk(self, raw_data, start):
        if start + len(raw_data) > MAX_DOCUMENT_SIZE:
            raise RequestDataTooBig("File exceeds the document size limit.")
        return super().receive_data_chunk(raw_data, start)
